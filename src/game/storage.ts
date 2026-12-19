// プレイ結果のブラウザ内保存（localStorage）。サーバーには保存しない。
// 保存するのは〔ランク／点数／結末／プレイ日時〕だけで、個人を特定できる情報は含めない。
// 読み書きに失敗してもプレイは続けられるよう、すべて try/catch で囲む。

import type { Outcome, Rank } from "./types.ts";

const KEY = "sagikamo.game.v1";

export interface SavedResult {
  rank: Rank;
  normalized: number;
  outcome: Outcome;
  playedAt: string;
}

interface SavedData {
  results: Record<string, SavedResult>;
}

const RANKS: readonly string[] = ["S", "A", "B", "C", "D"];
const OUTCOMES: readonly string[] = ["safe", "narrow", "victim"];

function isSavedResult(v: unknown): v is SavedResult {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.rank === "string" && RANKS.includes(r.rank) &&
    typeof r.normalized === "number" &&
    typeof r.outcome === "string" && OUTCOMES.includes(r.outcome) &&
    typeof r.playedAt === "string"
  );
}

export function loadResults(): Record<string, SavedResult> {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<SavedData> | null;
    const out: Record<string, SavedResult> = {};
    for (const [id, v] of Object.entries(parsed?.results ?? {})) {
      if (isSavedResult(v)) out[id] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** 直近の結果で上書きする */
export function saveResult(scenarioId: string, result: SavedResult): void {
  try {
    const data: SavedData = { results: { ...loadResults(), [scenarioId]: result } };
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // 保存できなくてもプレイは続ける（プライベートブラウズ等）
  }
}
