// プレイ結果のブラウザ内保存（localStorage）。サーバーには保存しない。
// 保存するのは〔ランク／点数／結末／プレイ日時〕だけで、個人を特定できる情報は含めない。
// 3本チャレンジの総合成績も同じキーの中に〔ランク／点数／プレイ日時〕だけを持つ（弱点タイプや選んだ内容は保存しない）。
// 読み書きに失敗してもプレイは続けられるよう、すべて try/catch で囲む。

import type { Outcome, Rank } from "./types.ts";

const KEY = "sagikamo.game.v1";

export interface SavedResult {
  rank: Rank;
  normalized: number;
  outcome: Outcome;
  playedAt: string;
}

/** 3本チャレンジの総合成績（直近の1回分） */
export interface SavedChallenge {
  rank: Rank;
  /** 0〜100（3本の平均） */
  score: number;
  playedAt: string;
}

interface SavedData {
  results: Record<string, SavedResult>;
  challenge?: SavedChallenge;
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

function isSavedChallenge(v: unknown): v is SavedChallenge {
  if (typeof v !== "object" || v === null) return false;
  const r = v as Record<string, unknown>;
  return (
    typeof r.rank === "string" && RANKS.includes(r.rank) &&
    typeof r.score === "number" &&
    typeof r.playedAt === "string"
  );
}

/** 保存内容を読む。形が合わないものは捨て、決めた項目だけを取り出す */
function loadData(): SavedData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { results: {} };
    const parsed = JSON.parse(raw) as Partial<SavedData> | null;
    const results: Record<string, SavedResult> = {};
    for (const [id, v] of Object.entries(parsed?.results ?? {})) {
      if (isSavedResult(v)) {
        results[id] = { rank: v.rank, normalized: v.normalized, outcome: v.outcome, playedAt: v.playedAt };
      }
    }
    const c = parsed?.challenge;
    return isSavedChallenge(c)
      ? { results, challenge: { rank: c.rank, score: c.score, playedAt: c.playedAt } }
      : { results };
  } catch {
    return { results: {} };
  }
}

function saveData(data: SavedData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // 保存できなくてもプレイは続ける（プライベートブラウズ等）
  }
}

export function loadResults(): Record<string, SavedResult> {
  return loadData().results;
}

/** 3本チャレンジの前回の総合成績（まだなければ null） */
export function loadChallenge(): SavedChallenge | null {
  return loadData().challenge ?? null;
}

/** 直近の結果で上書きする（3本チャレンジの総合成績は残す） */
export function saveResult(scenarioId: string, result: SavedResult): void {
  const data = loadData();
  saveData({ ...data, results: { ...data.results, [scenarioId]: result } });
}

/** 3本チャレンジの総合成績を、直近の結果で上書きする（シナリオごとの結果は残す） */
export function saveChallenge(challenge: SavedChallenge): void {
  saveData({ ...loadData(), challenge });
}
