// Cloudflare Worker: 静的アセット配信 ＋ 判定プロキシAPI（Phase E）
// 開発サーバー（src/server/dev_api.ts）と同一のエンドポイント仕様:
//   POST /api/judge, GET /api/stats, GET /api/contacts, GET /api/techniques
// 判定はステートレス。入力文面・画像をログ・ストレージに書かない（CLAUDE.mdルール2）。

import { AnthropicLlmClient } from "../src/lib/llm/anthropic.ts";
import { createJudgeContext, judgeText, techniqueLabel, type JudgeContext } from "../src/lib/judge/judge.ts";
import { handleLineWebhook } from "./line.ts";
import { handleGameResult, type GameKv } from "./game.ts";
import {
  currentYmJst, phoneToCsv, queryMonth, queryMonthRaw, queryPhoneMonth, queryPhoneMonthRaw,
  recordPhoneStat, recordStat, toCsv, type D1Like,
} from "./stats.ts";
import techniquesJson from "../data/config/techniques.json";
import statsJson from "../data/cache/stats.json";
import contactsJson from "../data/cache/contacts.json";
import townsJson from "../data/cache/towns.json";

// Durable Objects の最小型定義（@cloudflare/workers-types非依存）
interface DOStorage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<boolean>;
}
interface DOState {
  storage: DOStorage;
}
interface DONamespace {
  idFromName(name: string): unknown;
  get(id: unknown): { fetch(url: string): Promise<Response> };
}

interface Env {
  ANTHROPIC_API_KEY: string; // wrangler secret
  LLM_MODEL?: string;
  LLM_EFFORT?: "low" | "medium" | "high";
  LINE_CHANNEL_SECRET?: string; // wrangler secret（LINE Messaging API）
  LINE_CHANNEL_ACCESS_TOKEN?: string; // wrangler secret（LINE Messaging API）
  ASSETS: { fetch(request: Request): Promise<Response> };
  RL_DO?: DONamespace; // レート制限カウンタ
  STATS_DB?: D1Like; // 匿名統計カウンタ（D1）
  WARD_KV?: { get(key: string): Promise<string | null>; put(key: string, value: string): Promise<void> }; // LINE地域設定
  GAME_KV?: GameKv; // 体験機能の匿名集計カウンター（テスト環境のみ紐づけ。本番にはない）
  WARD_SALT?: string; // wrangler secret（LINE userIdハッシュ用）
  STATS_ADMIN_TOKEN?: string; // wrangler secret（/api/counts/export 認証用）
}

// ExecutionContext の最小型定義（@cloudflare/workers-types非依存）
interface ExecutionCtx {
  waitUntil(promise: Promise<unknown>): void;
}

/** レート制限カウンタ（Durable Object）。1分窓のリクエスト数を正確に数える */
export class JudgeRateLimiter {
  private state: DOState;
  constructor(state: DOState) {
    this.state = state;
  }
  async fetch(request: Request): Promise<Response> {
    const limit = Number(new URL(request.url).searchParams.get("limit") ?? "0");
    const window = Math.floor(Date.now() / 60_000);
    const key = `w:${window}`;
    const count = ((await this.state.storage.get<number>(key)) ?? 0) + 1;
    await this.state.storage.put(key, count);
    await this.state.storage.delete(`w:${window - 1}`); // 前の窓は掃除
    return new Response(JSON.stringify({ success: count <= limit }), {
      headers: { "Content-Type": "application/json" },
    });
  }
}

const RL_IP_LIMIT = 6; // IPあたり 6回/分
const RL_GLOBAL_LIMIT = 30; // 全体 30回/分（クレジット消費の上限）

async function checkRateLimit(env: Env, name: string, limit: number): Promise<boolean> {
  if (!env.RL_DO) return true;
  const stub = env.RL_DO.get(env.RL_DO.idFromName(name));
  const res = await stub.fetch(`https://rl/?limit=${limit}`);
  const body = (await res.json()) as { success: boolean };
  return body.success;
}

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

/** LINE userIdの保存キー（salt付きSHA-256。生のuserIdは保存しない: CLAUDE.mdルール2） */
async function wardKey(env: Env, userId: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(userId + (env.WARD_SALT ?? "")));
  return "ward:" + [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

let judgeCtx: JudgeContext | null = null;

/** 判定コンテキストのシングルトン（/api/judge とLINE Webhookで共用） */
function getJudgeCtx(env: Env): JudgeContext {
  if (!judgeCtx) {
    judgeCtx = createJudgeContext(
      new AnthropicLlmClient({ apiKey: env.ANTHROPIC_API_KEY, model: env.LLM_MODEL, effort: env.LLM_EFFORT }),
      techniquesJson,
    );
  }
  return judgeCtx;
}

async function handleJudge(request: Request, env: Env, ctx: ExecutionCtx): Promise<Response> {
  // レート制限（本文の検証より先に実施し、不正リクエストの連打も遮断する）
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  const [ipOk, globalOk] = await Promise.all([
    checkRateLimit(env, `ip:${ip}`, RL_IP_LIMIT),
    checkRateLimit(env, "global", RL_GLOBAL_LIMIT),
  ]);
  if (!ipOk || !globalOk) {
    return json(429, { error: "アクセスが集中しています。1分ほど待ってから、もう一度お試しください。" });
  }

  const body = (await request.json().catch(() => null)) as
    | {
        text?: unknown;
        image?: { mediaType?: unknown; dataBase64?: unknown };
        ward?: unknown;
        phone?: { band?: unknown; org?: unknown }; // 電話チェック経由のときの分類ID（番号そのものは受け取らない）
      }
    | null;
  if (!body) return json(400, { error: "リクエスト形式が不正です" });

  const text = typeof body.text === "string" ? body.text : "";
  if (text.length > 8000) {
    return json(400, { error: "文面が長すぎます（8000文字まで）" });
  }
  const ALLOWED_MEDIA = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
  let image: { mediaType: (typeof ALLOWED_MEDIA)[number]; dataBase64: string } | undefined;
  if (body.image) {
    const { mediaType, dataBase64 } = body.image;
    if (
      typeof mediaType !== "string" ||
      !ALLOWED_MEDIA.includes(mediaType as (typeof ALLOWED_MEDIA)[number]) ||
      typeof dataBase64 !== "string" ||
      !/^[A-Za-z0-9+/=]+$/.test(dataBase64)
    ) {
      return json(400, { error: "画像の形式が不正です（JPEG/PNG/WebP/GIFに対応）" });
    }
    if (dataBase64.length > 7_000_000) {
      return json(400, { error: "画像が大きすぎます（5MBまで）" });
    }
    image = { mediaType: mediaType as (typeof ALLOWED_MEDIA)[number], dataBase64 };
  }
  if (text.trim().length === 0 && !image) {
    return json(400, { error: "文面または画像を入力してください" });
  }

  const jc = getJudgeCtx(env);
  const result = await judgeText(jc, { text, image });
  // 匿名統計の加算（分類値のみ。本文は渡せない設計）。判定成功時のみ・レスポンスをブロックしない
  const ward = typeof body.ward === "string" || typeof body.ward === "number" ? String(body.ward) : "unknown";
  ctx.waitUntil(recordStat(env.STATS_DB, { ward, technique: result.technique, risk: result.risk, channel: "web" }));
  // 電話チェック経由なら、番号帯と名乗られた組織の分類IDも件数として加算（語彙外は記録側で落とす）
  if (body.phone && typeof body.phone === "object") {
    ctx.waitUntil(
      recordPhoneStat(env.STATS_DB, {
        band: typeof body.phone.band === "string" ? body.phone.band : "none",
        org: typeof body.phone.org === "string" ? body.phone.org : "none",
        channel: "web",
      }),
    );
  }
  return json(200, { ...result, techniqueLabel: techniqueLabel(jc.techniques, result.technique) });
}

/** 番号チェックだけで終えた場合の統計加算（番号帯の分類IDのみ受け取る。番号そのものは受け取らない） */
async function handlePhoneStat(request: Request, env: Env, ctx: ExecutionCtx): Promise<Response> {
  const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (!(await checkRateLimit(env, `pstat:${ip}`, 10))) return json(429, { error: "rate limited" });
  const body = (await request.json().catch(() => null)) as { band?: unknown } | null;
  if (!body || typeof body.band !== "string") return json(400, { error: "リクエスト形式が不正です" });
  ctx.waitUntil(recordPhoneStat(env.STATS_DB, { band: body.band, org: "none", channel: "web" }));
  return json(200, { ok: true });
}

/** 匿名統計の集計エンドポイント（/api/counts, /api/counts.csv, /api/counts/export） */
async function handleCounts(url: URL, request: Request, env: Env): Promise<Response> {
  if (!env.STATS_DB) return json(503, { error: "統計データは準備中です（データ取得不可）" });
  const monthParam = url.searchParams.get("month");
  if (monthParam && !/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
    return json(400, { error: "monthはYYYY-MM形式で指定してください" });
  }
  const ym = monthParam ?? currentYmJst();

  // 電話チェックの統計（番号帯 × 名乗られた組織）
  if (url.pathname === "/api/counts/phone/export") {
    const auth = request.headers.get("authorization") ?? "";
    if (!env.STATS_ADMIN_TOKEN || auth !== `Bearer ${env.STATS_ADMIN_TOKEN}`) {
      return json(401, { error: "認証が必要です" });
    }
    const rows = await queryPhoneMonthRaw(env.STATS_DB, ym);
    return json(200, { month: ym, generated_at: new Date().toISOString(), rows, total: rows.reduce((a, r) => a + (r.n ?? 0), 0) });
  }
  if (url.pathname === "/api/counts/phone" || url.pathname === "/api/counts/phone.csv") {
    const { rows, total } = await queryPhoneMonth(env.STATS_DB, ym);
    if (url.pathname.endsWith(".csv")) {
      return new Response(phoneToCsv(ym, rows), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="sagikamo_counts_phone_${ym}.csv"`,
          "Cache-Control": "public, max-age=3600",
        },
      });
    }
    return new Response(
      JSON.stringify({ month: ym, generated_at: new Date().toISOString(), rows, total }),
      { headers: { ...JSON_HEADERS, "Cache-Control": "public, max-age=3600" } },
    );
  }

  if (url.pathname === "/api/counts/export") {
    const auth = request.headers.get("authorization") ?? "";
    if (!env.STATS_ADMIN_TOKEN || auth !== `Bearer ${env.STATS_ADMIN_TOKEN}`) {
      return json(401, { error: "認証が必要です" });
    }
    const rows = await queryMonthRaw(env.STATS_DB, ym);
    return json(200, { month: ym, generated_at: new Date().toISOString(), rows, total: rows.reduce((a, r) => a + (r.n ?? 0), 0) });
  }

  const { rows, total } = await queryMonth(env.STATS_DB, ym);
  if (url.pathname === "/api/counts.csv") {
    return new Response(toCsv(ym, rows), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="sagikamo_counts_${ym}.csv"`,
        "Cache-Control": "public, max-age=3600",
      },
    });
  }
  if (url.pathname === "/api/counts") {
    return new Response(
      JSON.stringify({ month: ym, generated_at: new Date().toISOString(), rows, total }),
      { headers: { ...JSON_HEADERS, "Cache-Control": "public, max-age=3600" } },
    );
  }
  return json(404, { error: "not found" });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionCtx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        if (url.pathname === "/api/stats" && request.method === "GET") return json(200, statsJson);
        if (url.pathname === "/api/contacts" && request.method === "GET") return json(200, contactsJson);
        if (url.pathname === "/api/towns" && request.method === "GET") return json(200, townsJson);
        if (url.pathname === "/api/techniques" && request.method === "GET") return json(200, techniquesJson);
        if (url.pathname === "/api/judge" && request.method === "POST") return await handleJudge(request, env, ctx);
        if (url.pathname === "/api/phone-stat" && request.method === "POST") return await handlePhoneStat(request, env, ctx);
        if (url.pathname.startsWith("/api/counts") && request.method === "GET") return await handleCounts(url, request, env);
        if (url.pathname === "/api/game/result" && request.method === "POST") {
          // GAME_KV の紐づけがない環境（本番）では存在しないAPIとして扱う
          if (!env.GAME_KV) return json(404, { error: "not found" });
          const ip = request.headers.get("cf-connecting-ip") ?? "unknown";
          if (!(await checkRateLimit(env, `game:${ip}`, 10))) return json(429, { error: "rate limited" });
          return await handleGameResult(request, env.GAME_KV);
        }
        if (url.pathname === "/api/line/webhook" && request.method === "POST") {
          return await handleLineWebhook(request, env, ctx, {
            judge: async (input) => {
              const jc = getJudgeCtx(env);
              const result = await judgeText(jc, input);
              return { ...result, techniqueLabel: techniqueLabel(jc.techniques, result.technique) };
            },
            checkRateLimit: (name, limit) => checkRateLimit(env, name, limit),
            getWard: async (userId) => (env.WARD_KV ? env.WARD_KV.get(await wardKey(env, userId)) : null),
            setWard: async (userId, code) => {
              if (env.WARD_KV) await env.WARD_KV.put(await wardKey(env, userId), code);
            },
            recordStat: (rec) => recordStat(env.STATS_DB, { ...rec, channel: "line" }),
            recordPhoneStat: (band) => recordPhoneStat(env.STATS_DB, { band, org: "none", channel: "line" }),
          });
        }
        return json(404, { error: "not found" });
      } catch (e) {
        // 入力文面がエラーメッセージ経由で漏れないよう定型文のみ返す
        const msg = e instanceof Error ? e.message : "";
        console.error(`[api] ${request.method} ${url.pathname} error: ${msg.slice(0, 200)}`);
        return json(500, { error: "判定サービスでエラーが発生しました。しばらくしてからもう一度お試しください。" });
      }
    }
    return env.ASSETS.fetch(request);
  },
};
