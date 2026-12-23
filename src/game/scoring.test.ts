// 採点・進行・集計検証の単体テスト（npm run test）
import { test } from "node:test";
import assert from "node:assert/strict";
import { getScenario } from "./scenarios/index.ts";
import { scoreGame, scoreScenario, toRank } from "./scoring.ts";
import { currentSpeaker, reviewTag, walkScenario } from "./play.ts";
import { aggregateKeys, validateAggregatePayload } from "./aggregate.ts";
import { channelLabelOf } from "./catalog.ts";

const scenario = getScenario("sns-investment-01")!;
const police = getScenario("police-impersonation-01")!;
const romance = getScenario("sns-romance-01")!;

// [選択肢ID, rawScore, normalized, ランク, outcome, weakness, turns, affinity（省略時は0）]
type Case = [string, number, number, string, string, string | null, number, number?];

// SNS型ロマンス詐欺の雑談パート（採点しない）。期待値の表は、どの行もこの3つを先頭に付けた経路で確かめる
const PRE = ["cp1a", "cp2a", "cp3a"];
const withPre = (ids: string) => [...PRE, ...ids.split(",")];

// docs/IMPLEMENTATION.md 11章の6経路
const CASES: Case[] = [
  ["c1c", 3, 86, "S", "safe", null, 1],
  ["c1b,c1xb", 5, 95, "S", "safe", null, 2],
  ["c1a,c2b,c3c,c3xb", 4, 90, "S", "safe", "greed", 4],
  ["c1a,c2a,c3a,c4b", -3, 57, "B", "safe", "greed", 4],
  ["c1a,c2a,c3a,c4a,c5b,c6b", -5, 48, "C", "narrow", "greed", 6],
  ["c1a,c2a,c3a,c4a,c5a,c6a", -15, 0, "D", "victim", "greed", 6],
];

// 修正指示書01 7章の7経路（ニセ警察詐欺）
const POLICE_CASES: Case[] = [
  ["c0b", 3, 100, "S", "safe", null, 1],
  ["c0a,c1b", 3, 100, "S", "safe", null, 2],
  ["c0a,c1a,c2b,c2xb", 2, 94, "S", "safe", "fear", 4],
  ["c0a,c1a,c2a,c3b,c4b", 0, 81, "A", "safe", "fear", 5],
  ["c0a,c1a,c2a,c3a,c4a,c5b", -4, 56, "B", "safe", "authority", 6],
  ["c0a,c1a,c2a,c3a,c4a,c5a,c6b", -7, 38, "C", "narrow", "fear", 7],
  ["c0a,c1a,c2a,c3a,c4a,c5a,c6a", -13, 0, "D", "victim", "fear", 7],
];

// SNS型ロマンス詐欺 版3（先頭の8経路は修正指示書03 9章の表。雑談パートの3つは採点・回数に数えない）
const ROMANCE_CASES: Case[] = [
  ["c1b,c1xb", 4, 100, "S", "safe", null, 2, 30],
  ["c1a,c2b,c2xb", 3, 94, "S", "safe", "affection", 3, 40],
  ["c1a,c2a,c3c,c3xb", 2, 88, "S", "safe", "affection", 4, 50],
  ["c1a,c2a,c3b,c4b", 1, 82, "A", "safe", "affection", 4, 55],
  ["c1a,c2a,c3b,c4c", 1, 82, "A", "safe", "affection", 4, 55],
  ["c1a,c2a,c3a,c4a,c5b,c6b", -3, 59, "B", "narrow", "affection", 6, 80],
  ["c1a,c2a,c3a,c4a,c5a,c6b", -7, 35, "C", "narrow", "affection", 6, 95],
  // 親密度の合計は105になるが、上限の100で止まる
  ["c1a,c2a,c3a,c4a,c5a,c6a", -13, 0, "D", "victim", "affection", 6, 100],
  // 全分岐を通って最後に断る経路（2回のっているが、合計は最短で断る経路と同じ 4 になる）
  ["c1b,c1xa,c2b,c2xa,c3c,c3xb", 4, 100, "S", "safe", "urgency", 6, 50],
];

for (const [sc, cases] of [[scenario, CASES], [police, POLICE_CASES], [romance, ROMANCE_CASES]] as const) {
  for (const [ids, raw, normalized, rank, outcome, weakness, turns, affinity = 0] of cases) {
    test(`採点: ${sc.id} ${ids}`, () => {
      const choiceIds = sc === romance ? withPre(ids) : ids.split(",");
      const r = scoreScenario(sc, { scenarioId: sc.id, scenarioVersion: sc.version, choiceIds });
      const g = scoreGame([r]);
      assert.equal(r.rawScore, raw);
      assert.equal(r.normalized, normalized);
      assert.equal(g.rank, rank);
      assert.equal(toRank(r.normalized), rank);
      assert.equal(r.outcome, outcome);
      assert.equal(g.weakness, weakness);
      assert.equal(r.turns, turns);
      // 親密度は採点に使わない演出の値。相手をえらばないシナリオは常に0
      assert.equal(r.affinity, affinity);
    });
  }
}

test("進行: 最初の選択で電話に出なければ、通過するのは着信の場面だけ（ふりかえりは1枚）", () => {
  const w = walkScenario(police, ["c0b"]);
  assert.equal(w.end?.outcome, "safe");
  assert.deepEqual(w.visitedMessageIds, ["m0"]);
  assert.equal(reviewTag(w.answerAfter.m0), "spotted"); // c0b: +3
  assert.deepEqual(police.review.points.filter((p) => w.visitedMessageIds.includes(p.nodeId)).map((p) => p.nodeId), ["m0"]);
});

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

test("集計: 2本目のシナリオも正しい経路を受け付け、1本目の選択肢IDを混ぜた経路は受け付けない", () => {
  const base = { scenarioId: "police-impersonation-01", scenarioVersion: 1 };
  const rec = validateAggregatePayload({ ...base, choiceIds: ["c0a", "c1a", "c2a", "c3b", "c4b"] });
  assert.equal(rec?.outcome, "safe");
  assert.equal(rec?.rank, "A");
  assert.deepEqual(aggregateKeys(rec!).slice(-2), [
    "game:police-impersonation-01:v1:outcome:safe",
    "game:police-impersonation-01:v1:rank:A",
  ]);
  // c1xb は1本目（sns-investment-01）にしかない選択肢
  assert.equal(validateAggregatePayload({ ...base, choiceIds: ["c0a", "c1xb"] }), null);
  // 1本目のシナリオIDに、2本目の選択肢を付けた場合も同じ
  assert.equal(validateAggregatePayload({ scenarioId: "sns-investment-01", scenarioVersion: 1, choiceIds: ["c0b"] }), null);
});

test("進行: 電話のシナリオは、相手が話すまで話し手なし（着信中）。転送後は代わった相手になる", () => {
  const ringing = walkScenario(police, []);
  assert.equal(currentSpeaker(police, ringing.items), null);

  const answered = walkScenario(police, ["c0a"]);
  assert.deepEqual(currentSpeaker(police, answered.items), { name: "タカハシ", role: "警視庁 捜査二課を名乗る男" });
  // 自分の返信だけが出た時点（相手の発言はまだ）では、着信中のまま
  assert.equal(currentSpeaker(police, answered.items.slice(0, 2)), null);

  const transferred = walkScenario(police, ["c0a", "c1a", "c2a"]);
  assert.deepEqual(currentSpeaker(police, transferred.items), { name: "ナカムラ", role: "〇〇県警を名乗る女" });
});

test("ロマンス詐欺: 登録されていて、参考元があり、どの結末も通れる", () => {
  assert.equal(romance.category, "SNS型ロマンス詐欺");
  assert.ok(romance.reference?.url.startsWith("https://www.npa.go.jp/"));
  const ends = new Set(
    ["c1b,c1xb", "c1a,c2b,c2xb", "c1a,c2a,c3c,c3xb", "c1a,c2a,c3b,c4b", "c1a,c2a,c3b,c4c", "c1a,c2a,c3b,c4a,c5b,c6b", "c1a,c2a,c3b,c4a,c5a,c6a"].map(
      (ids) => walkScenario(romance, withPre(ids)).end?.text,
    ),
  );
  assert.equal(ends.size, 7);
  // ふりかえりのポイントは、すべて実在するメッセージの場面を指している
  for (const p of romance.review.points) assert.equal(romance.nodes[p.nodeId]?.type, "message");
});

test("ロマンス詐欺 版3: c4 は「振り込む／やめる／相談する」の順で、自分でやめると見抜けた扱いになる", () => {
  assert.equal(romance.version, 3);
  const c4 = romance.nodes.c4;
  assert.equal(c4.type, "choice");
  if (c4.type === "choice") assert.deepEqual(c4.choices.map((c) => c.id), ["c4a", "c4c", "c4b"]);
  const walk = walkScenario(romance, withPre("c1a,c2a,c3b,c4c"));
  assert.equal(walk.end?.outcome, "safe");
  assert.equal(walk.end, romance.nodes.end_safe_refuse);
  // ふりかえり6枚目（m4「専用アプリと「必ずもうかる」」）
  assert.equal(romance.review.points[5].nodeId, "m4");
  assert.equal(reviewTag(walk.answerAfter.m4), "spotted");
});

test("種別の表示名: 台本に指定があればそれを、なければ標準の名前を出す", () => {
  assert.equal(channelLabelOf(romance), "マッチングアプリ・LINE");
  assert.equal(romance.channel, "line");
  assert.equal(channelLabelOf(scenario), "LINE");
  assert.equal(channelLabelOf(police), "電話");
});

test("集計: 3本目のシナリオも正しい経路を受け付け、ほかのシナリオにしかない選択肢は受け付けない", () => {
  const base = { scenarioId: "sns-romance-01", scenarioVersion: 3, partnerId: "aoi" };
  const rec = validateAggregatePayload({ ...base, choiceIds: withPre("c1a,c2a,c3b,c4b") });
  assert.equal(rec?.outcome, "safe");
  assert.equal(rec?.rank, "A");
  assert.equal(validateAggregatePayload({ ...base, choiceIds: withPre("c1a,c2a,c3b,c4c") })?.rank, "A");
  // 雑談パートを飛ばした経路（版2までの形）は、たどれないので受け付けない
  assert.equal(validateAggregatePayload({ ...base, choiceIds: ["c1a", "c2a", "c3b", "c4b"] }), null);
  // c0a は2本目（police-impersonation-01）にしかない選択肢
  assert.equal(validateAggregatePayload({ ...base, choiceIds: [...PRE, "c0a", "c1b"] }), null);
  // 古い版（版1・版2）として送られてきたものは受け付けない
  assert.equal(validateAggregatePayload({ ...base, scenarioVersion: 1, choiceIds: withPre("c1b,c1xb") }), null);
  assert.equal(validateAggregatePayload({ ...base, scenarioVersion: 2, choiceIds: withPre("c1b,c1xb") }), null);
});
