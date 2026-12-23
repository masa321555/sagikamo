// 3本チャレンジの単体テスト: 総合成績（scoreGame）、ルート解析、端末内保存（npm run test）
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { CHALLENGE_SCENARIO_IDS, getScenario } from "./scenarios/index.ts";
import { scoreGame, scoreScenario, toRank } from "./scoring.ts";
import { CHALLENGE_LENGTH, challengeHash, gameHash, isBareGameView, parseGameRoute } from "./routeParse.ts";
import { loadChallenge, loadResults, saveChallenge, saveResult } from "./storage.ts";
import type { ScenarioResult } from "./types.ts";

/** 3本それぞれの経路（出題順）を採点する */
function scoreAll(paths: string[][]): ScenarioResult[] {
  return paths.map((choiceIds, i) => {
    const s = getScenario(CHALLENGE_SCENARIO_IDS[i])!;
    return scoreScenario(s, { scenarioId: s.id, scenarioVersion: s.version, choiceIds });
  });
}

test("3本チャレンジ: 出題順は SNS型投資詐欺 → ニセ警察詐欺 → SNS型ロマンス詐欺 の固定", () => {
  assert.equal(CHALLENGE_SCENARIO_IDS.length, CHALLENGE_LENGTH);
  assert.deepEqual(
    CHALLENGE_SCENARIO_IDS.map((id) => getScenario(id)?.category),
    ["SNS型投資詐欺", "ニセ警察詐欺", "SNS型ロマンス詐欺"],
  );
});

// 修正指示書02 D-5 の2ケース（手計算した期待値）
test("総合成績: 3本ともすぐに離れる → 95点・S・弱点なし", () => {
  const results = scoreAll([["c1c"], ["c0b"], ["cp1a", "cp2a", "cp3a", "c1b", "c1xb"]]);
  assert.deepEqual(results.map((r) => r.normalized), [86, 100, 100]);
  const g = scoreGame(results);
  assert.equal(g.score, 95);
  assert.equal(g.rank, "S");
  assert.equal(g.weakness, null);
  // シナリオ別の行に出すランクは、そのシナリオ単体のもの
  assert.deepEqual(g.scenarios.map((r) => toRank(r.normalized)), ["S", "S", "S"]);
});

test("総合成績: 3本とも最後まで相手に従う → 0点・D・弱点は恐怖", () => {
  const results = scoreAll([
    ["c1a", "c2a", "c3a", "c4a", "c5a", "c6a"],
    ["c0a", "c1a", "c2a", "c3a", "c4a", "c5a", "c6a"],
    // 3本目は雑談パート（採点しない）を先に通る
    ["cp1a", "cp2a", "cp3a", "c1a", "c2a", "c3a", "c4a", "c5a", "c6a"],
  ]);
  assert.deepEqual(results.map((r) => r.outcome), ["victim", "victim", "victim"]);
  const g = scoreGame(results);
  assert.equal(g.score, 0);
  assert.equal(g.rank, "D");
  assert.equal(g.weakness, "fear");
});

test("ルート: 3本チャレンジのハッシュを解釈する", () => {
  assert.deepEqual(parseGameRoute("#/game/challenge/1"), { view: "intro", scenarioId: null, challenge: 1 });
  assert.deepEqual(parseGameRoute("#/game/challenge/2/play"), { view: "play", scenarioId: null, challenge: 2 });
  assert.deepEqual(parseGameRoute("#/game/challenge/3/ending"), { view: "ending", scenarioId: null, challenge: 3 });
  assert.deepEqual(parseGameRoute("#/game/challenge/3/review"), { view: "review", scenarioId: null, challenge: 3 });
  assert.deepEqual(parseGameRoute("#/game/challenge/result"), { view: "result", scenarioId: null, challenge: "result" });
  assert.equal(challengeHash(1), "#/game/challenge/1");
  assert.equal(challengeHash(2, "play"), "#/game/challenge/2/play");
  assert.equal(challengeHash("result"), "#/game/challenge/result");
  // プレイ中はヘッダー・フッターなし、総合成績はあり（1本プレイと同じ）
  assert.equal(isBareGameView(parseGameRoute(challengeHash(2, "review"))!.view), true);
  assert.equal(isBareGameView(parseGameRoute(challengeHash("result"))!.view), false);
});

test("ルート: 形の合わない3本チャレンジのハッシュは、知らないシナリオ扱い（体験トップへ戻す）", () => {
  for (const hash of [
    "#/game/challenge",
    "#/game/challenge/0",
    "#/game/challenge/4",
    "#/game/challenge/01",
    "#/game/challenge/1.5",
    "#/game/challenge/2/result",
    "#/game/challenge/2/unknown",
    "#/game/challenge/result/extra",
  ]) {
    const r = parseGameRoute(hash);
    assert.equal(r?.challenge, null, hash);
    assert.equal(getScenario(r?.scenarioId ?? ""), null, hash);
  }
});

test("ルート: 1本ずつのプレイのハッシュは従来どおり", () => {
  assert.deepEqual(parseGameRoute("#/game"), { view: "top", scenarioId: null, challenge: null });
  assert.deepEqual(parseGameRoute("#/game/sns-romance-01"), { view: "intro", scenarioId: "sns-romance-01", challenge: null });
  assert.deepEqual(parseGameRoute("#/game/sns-romance-01/result"), { view: "result", scenarioId: "sns-romance-01", challenge: null });
  assert.equal(parseGameRoute("#/map"), null);
  assert.equal(gameHash("sns-romance-01", "play"), "#/game/sns-romance-01/play");
});

// ---- 端末内保存（localStorage を差し替えて確かめる） ----
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
};
beforeEach(() => store.clear());

test("保存: 総合成績とシナリオごとの結果は、互いに上書きしない", () => {
  assert.equal(loadChallenge(), null);
  saveResult("sns-investment-01", { rank: "S", normalized: 86, outcome: "safe", playedAt: "2026-12-21T00:00:00.000Z" });
  saveChallenge({ rank: "A", score: 78, playedAt: "2026-12-21T00:05:00.000Z" });
  saveResult("sns-romance-01", { rank: "D", normalized: 0, outcome: "victim", playedAt: "2026-12-21T00:06:00.000Z" });
  assert.deepEqual(loadChallenge(), { rank: "A", score: 78, playedAt: "2026-12-21T00:05:00.000Z" });
  assert.deepEqual(Object.keys(loadResults()).sort(), ["sns-investment-01", "sns-romance-01"]);
  // 直近の結果で上書きする
  saveChallenge({ rank: "S", score: 95, playedAt: "2026-12-21T00:10:00.000Z" });
  assert.equal(loadChallenge()?.rank, "S");
  assert.equal(loadResults()["sns-romance-01"].rank, "D");
});

test("保存: 端末に残すのは決めた項目だけ（選んだ内容や弱点タイプは残さない）", () => {
  saveResult("sns-investment-01", { rank: "S", normalized: 86, outcome: "safe", playedAt: "2026-12-21T00:00:00.000Z" });
  saveChallenge({ rank: "A", score: 78, playedAt: "2026-12-21T00:05:00.000Z" });
  const raw = JSON.parse(store.get("sagikamo.game.v1")!);
  assert.deepEqual(Object.keys(raw).sort(), ["challenge", "results"]);
  assert.deepEqual(Object.keys(raw.challenge).sort(), ["playedAt", "rank", "score"]);
  assert.deepEqual(Object.keys(raw.results["sns-investment-01"]).sort(), ["normalized", "outcome", "playedAt", "rank"]);
});

test("保存: 形の合わない総合成績は読まない（シナリオごとの結果は読める）", () => {
  store.set(
    "sagikamo.game.v1",
    JSON.stringify({
      results: { "sns-investment-01": { rank: "S", normalized: 86, outcome: "safe", playedAt: "x" } },
      challenge: { rank: "Z", score: "100" },
    }),
  );
  assert.equal(loadChallenge(), null);
  assert.equal(loadResults()["sns-investment-01"].rank, "S");
  store.set("sagikamo.game.v1", "not json");
  assert.equal(loadChallenge(), null);
  assert.deepEqual(loadResults(), {});
});
