// 体験機能の匿名集計API: POST /api/game/result
// 保存するのはKVカウンターの件数だけ（シナリオ×えらんだ相手／選択肢／結末／ランク）。
// IPアドレス・User-Agent・時刻・個人を特定できる情報は保存しない。
// GAME_KV の紐づけがある環境（テスト環境）でのみ有効。本番には紐づけがなく、呼び出し側で404になる。

import { aggregateKeys, validateAggregatePayload } from "../src/game/aggregate.ts";

export interface GameKv {
  get(key: string): Promise<string | null>;
  put(key: string, value: string): Promise<void>;
}

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

async function increment(kv: GameKv, key: string): Promise<void> {
  // TODO: KVは読み取り→書き込みの間に他のリクエストが入ると加算を取りこぼす。
  // 今回のテストでは許容する。正確に数える必要が出たら D1 の UPSERT か Durable Objects に移す。
  const current = Number.parseInt((await kv.get(key)) ?? "0", 10);
  await kv.put(key, String((Number.isFinite(current) ? current : 0) + 1));
}

export async function handleGameResult(request: Request, kv: GameKv): Promise<Response> {
  const body: unknown = await request.json().catch(() => null);
  const rec = validateAggregatePayload(body);
  if (!rec) return json(400, { error: "リクエスト形式が不正です" });
  await Promise.all(aggregateKeys(rec).map((key) => increment(kv, key)));
  return json(200, { ok: true });
}
