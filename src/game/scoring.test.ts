// 採点・進行・集計検証の単体テスト（npm run test）
import { test } from "node:test";
import assert from "node:assert/strict";
import { getScenario } from "./scenarios/index.ts";
import { scoreGame, scoreScenario, toRank } from "./scoring.ts";
import { reviewTag, walkScenario } from "./play.ts";
import { aggregateKeys, validateAggregatePayload } from "./aggregate.ts";

const scenario = getScenario("sns-investment-01")!;
const log = (ids: string) => ({ scenarioId: scenario.id, scenarioVersion: scenario.version, choiceIds: ids.split(",") });

// 指示書 11章の6経路: [選択肢ID, rawScore, normalized, ランク, outcome, weakness, turns]
const CASES: [string, number, number, string, string, string | null, number][] = [
  ["c1c", 3, 86, "S", "safe", null, 1],
  ["c1b,c1xb", 5, 95, "S", "safe", null, 2],
  ["c1a,c2b,c3c,c3xb", 4, 90, "S", "safe", "greed", 4],
  ["c1a,c2a,c3a,c4b", -3, 57, "B", "safe", "greed", 4],
  ["c1a,c2a,c3a,c4a,c5b,c6b", -5, 48, "C", "narrow", "greed", 6],
  ["c1a,c2a,c3a,c4a,c5a,c6a", -15, 0, "D", "victim", "greed", 6],
];

for (const [ids, raw, normalized, rank, outcome, weakness, turns] of CASES) {
  test(`採点: ${ids}`, () => {
    const r = scoreScenario(scenario, log(ids));
    const g = scoreGame([r]);
    assert.equal(r.rawScore, raw);
    assert.equal(r.normalized, normalized);
    assert.equal(g.rank, rank);
    assert.equal(toRank(r.normalized), rank);
    assert.equal(r.outcome, outcome);
    assert.equal(g.weakness, weakness);
    assert.equal(r.turns, turns);
  });
}

test("進行: 途中までなら次の選択肢を返し、結末まで行けば end を返す", () => {
  const start = walkScenario(scenario, []);
  assert.equal(start.end, null);
  assert.deepEqual(start.pending?.choices.map((c) => c.id), ["c1a", "c1b", "c1c"]);
  assert.equal(start.items.length, 3);

  const done = walkScenario(scenario, ["c1a", "c2b", "c3c", "c3xb"]);
  assert.equal(done.pending, null);
  assert.equal(done.end?.outcome, "safe");
  assert.deepEqual(done.visitedMessageIds, ["m1", "m2", "m2a", "m2b", "m2c", "m3", "m3x"]);
});

test("進行: ふりかえりのタグは直後に答えた選択肢の点数で決まる", () => {
  const w = walkScenario(scenario, ["c1a", "c2b", "c3c", "c3xb"]);
  assert.equal(reviewTag(w.answerAfter.m1), "fell"); // c1a: -1
  assert.equal(reviewTag(w.answerAfter.m2a), "waited"); // c2b: 0
  assert.equal(reviewTag(w.answerAfter.m3), "spotted"); // c3c: +2
  assert.equal(reviewTag(w.answerAfter.m3x), "spotted"); // c3xb: +3
});

test("進行: 存在しない選択肢・結末後の余分な選択肢は例外", () => {
  assert.throws(() => walkScenario(scenario, ["zzz"]));
  assert.throws(() => walkScenario(scenario, ["c1c", "c2a"]));
});

test("集計: 正しい経路だけ受け付け、結末とランクはサーバー側で再計算する", () => {
  const rec = validateAggregatePayload({
    scenarioId: "sns-investment-01", scenarioVersion: 1, choiceIds: ["c1a", "c2a", "c3a", "c4b"],
    outcome: "victim", rank: "D", // 送られてきた値は信用しない
  });
  assert.equal(rec?.outcome, "safe");
  assert.equal(rec?.rank, "B");
  assert.deepEqual(aggregateKeys(rec!), [
    "game:sns-investment-01:v1:choice:c1a",
    "game:sns-investment-01:v1:choice:c2a",
    "game:sns-investment-01:v1:choice:c3a",
    "game:sns-investment-01:v1:choice:c4b",
    "game:sns-investment-01:v1:outcome:safe",
    "game:sns-investment-01:v1:rank:B",
  ]);
});

test("集計: 未知のシナリオ・未知の選択肢・途中までの経路・余分な選択肢・形式不正は受け付けない", () => {
  const base = { scenarioId: "sns-investment-01", scenarioVersion: 1 };
  assert.equal(validateAggregatePayload({ ...base, scenarioId: "unknown", choiceIds: ["c1c"] }), null);
  assert.equal(validateAggregatePayload({ ...base, scenarioVersion: 2, choiceIds: ["c1c"] }), null);
  assert.equal(validateAggregatePayload({ ...base, choiceIds: ["zzz"] }), null);
  assert.equal(validateAggregatePayload({ ...base, choiceIds: ["c1a"] }), null);
  assert.equal(validateAggregatePayload({ ...base, choiceIds: ["c1c", "c2a"] }), null);
  assert.equal(validateAggregatePayload({ ...base, choiceIds: [] }), null);
  assert.equal(validateAggregatePayload({ ...base, choiceIds: "c1c" }), null);
  assert.equal(validateAggregatePayload(null), null);
});
