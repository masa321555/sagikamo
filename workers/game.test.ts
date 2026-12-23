// 体験機能の集計APIの単体テスト（npm run test）。KVはメモリ上の偽物を使う
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleGameResult, type GameKv } from "./game.ts";

function fakeKv(): GameKv & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    get: async (key) => store.get(key) ?? null,
    put: async (key, value) => void store.set(key, value),
  };
}

const post = (body: unknown) =>
  new Request("https://example.test/api/game/result", {
    method: "POST",
    headers: { "Content-Type": "application/json", "User-Agent": "test-agent", "cf-connecting-ip": "203.0.113.1" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

test("集計API: 正しい経路は200で、選択肢・結末・ランクのカウンターを加算する", async () => {
  const kv = fakeKv();
  const body = { scenarioId: "sns-investment-01", scenarioVersion: 1, choiceIds: ["c1b", "c1xb"], outcome: "safe", rank: "S" };
  assert.equal((await handleGameResult(post(body), kv)).status, 200);
  assert.equal((await handleGameResult(post(body), kv)).status, 200);
  assert.deepEqual(Object.fromEntries(kv.store), {
    "game:sns-investment-01:v1:choice:c1b": "2",
    "game:sns-investment-01:v1:choice:c1xb": "2",
    "game:sns-investment-01:v1:outcome:safe": "2",
    "game:sns-investment-01:v1:rank:S": "2",
  });
});

test("集計API: 保存するのはカウンターだけ（IP・User-Agent・時刻を含むキーや値を作らない）", async () => {
  const kv = fakeKv();
  await handleGameResult(post({ scenarioId: "sns-investment-01", scenarioVersion: 1, choiceIds: ["c1c"] }), kv);
  for (const [key, value] of kv.store) {
    assert.match(key, /^game:sns-investment-01:v1:(choice|outcome|rank):[A-Za-z0-9]+$/);
    assert.match(value, /^\d+$/);
  }
});

test("集計API: 2本目のシナリオの正しい経路は200で、そのシナリオのキーにだけ加算する", async () => {
  const kv = fakeKv();
  const body = { scenarioId: "police-impersonation-01", scenarioVersion: 1, choiceIds: ["c0a", "c1b"] };
  assert.equal((await handleGameResult(post(body), kv)).status, 200);
  assert.deepEqual(Object.fromEntries(kv.store), {
    "game:police-impersonation-01:v1:choice:c0a": "1",
    "game:police-impersonation-01:v1:choice:c1b": "1",
    "game:police-impersonation-01:v1:outcome:safe": "1",
    "game:police-impersonation-01:v1:rank:S": "1",
  });
});

test("集計API: 1本目の選択肢IDを2本目に混ぜた経路は400で、何も保存しない", async () => {
  const kv = fakeKv();
  // c1xb は1本目（sns-investment-01）にしかない選択肢
  const body = { scenarioId: "police-impersonation-01", scenarioVersion: 1, choiceIds: ["c0a", "c1xb"] };
  assert.equal((await handleGameResult(post(body), kv)).status, 400);
  assert.equal(kv.store.size, 0);
});

// SNS型ロマンス詐欺（版3）は、雑談パートの選択肢（cp…）とえらんだ相手のIDも送る
const ROMANCE = { scenarioId: "sns-romance-01", scenarioVersion: 3 };
const PRE = ["cp1a", "cp2a", "cp3a"];

test("集計API: 相手をえらぶシナリオは、相手のIDと雑談パートの選択肢も件数として数える", async () => {
  const kv = fakeKv();
  const body = { ...ROMANCE, partnerId: "aoi", choiceIds: [...PRE, "c1b", "c1xb"] };
  assert.equal((await handleGameResult(post(body), kv)).status, 200);
  assert.deepEqual(Object.fromEntries(kv.store), {
    "game:sns-romance-01:v3:partner:aoi": "1",
    "game:sns-romance-01:v3:choice:cp1a": "1",
    "game:sns-romance-01:v3:choice:cp2a": "1",
    "game:sns-romance-01:v3:choice:cp3a": "1",
    "game:sns-romance-01:v3:choice:c1b": "1",
    "game:sns-romance-01:v3:choice:c1xb": "1",
    "game:sns-romance-01:v3:outcome:safe": "1",
    "game:sns-romance-01:v3:rank:S": "1",
  });
  // 別の相手は別のカウンターになる
  assert.equal((await handleGameResult(post({ ...body, partnerId: "minami" }), kv)).status, 200);
  assert.equal(kv.store.get("game:sns-romance-01:v3:partner:minami"), "1");
  assert.equal(kv.store.get("game:sns-romance-01:v3:partner:aoi"), "1");
  // 途中までの経路は受け付けない
  const partial = { ...ROMANCE, partnerId: "aoi", choiceIds: [...PRE, "c1a", "c2a"] };
  assert.equal((await handleGameResult(post(partial), fakeKv())).status, 400);
});

test("集計API: c4c を含む経路を数え、古い版（版1・版2）として送られたものは400", async () => {
  const kv = fakeKv();
  const body = { ...ROMANCE, partnerId: "minami", choiceIds: [...PRE, "c1a", "c2a", "c3b", "c4c"] };
  assert.equal((await handleGameResult(post(body), kv)).status, 200);
  assert.equal(kv.store.get("game:sns-romance-01:v3:choice:c4c"), "1");
  assert.equal(kv.store.get("game:sns-romance-01:v3:rank:A"), "1");
  assert.equal(kv.store.size, 10); // 相手1 + 選択肢7 + 結末1 + ランク1
  for (const scenarioVersion of [1, 2]) {
    const kvOld = fakeKv();
    assert.equal((await handleGameResult(post({ ...body, scenarioVersion }), kvOld)).status, 400);
    assert.equal(kvOld.store.size, 0);
  }
});

test("集計API: 相手のIDが台本にない・足りない・余分な場合は400で、何も保存しない", async () => {
  const choiceIds = [...PRE, "c1b", "c1xb"];
  const bad: unknown[] = [
    { ...ROMANCE, partnerId: "nobody", choiceIds }, // 台本の partners にないID
    { ...ROMANCE, choiceIds }, // 相手をえらぶシナリオなのに、相手のIDがない
    { ...ROMANCE, partnerId: null, choiceIds },
    { ...ROMANCE, partnerId: 1, choiceIds },
    // 相手をえらばないシナリオに、相手のIDを付けたもの
    { scenarioId: "sns-investment-01", scenarioVersion: 1, partnerId: "aoi", choiceIds: ["c1c"] },
    { scenarioId: "police-impersonation-01", scenarioVersion: 1, partnerId: "aoi", choiceIds: ["c0b"] },
  ];
  for (const body of bad) {
    const kv = fakeKv();
    assert.equal((await handleGameResult(post(body), kv)).status, 400, JSON.stringify(body));
    assert.equal(kv.store.size, 0);
  }
  // 相手をえらばないシナリオは、相手のIDが null でも項目なしでも受け付ける
  const kv = fakeKv();
  assert.equal((await handleGameResult(post({ scenarioId: "sns-investment-01", scenarioVersion: 1, partnerId: null, choiceIds: ["c1c"] }), kv)).status, 200);
  assert.ok(![...kv.store.keys()].some((k) => k.includes(":partner:")));
});

test("集計API: 未知の値・不正な形式は400で、何も保存しない", async () => {
  const kv = fakeKv();
  const bad: unknown[] = [
    { scenarioId: "unknown", scenarioVersion: 1, choiceIds: ["c1c"] },
    { scenarioId: "sns-investment-01", scenarioVersion: 1, choiceIds: ["zzz"] },
    { scenarioId: "sns-investment-01", scenarioVersion: 1, choiceIds: ["c1a"] },
    { scenarioId: "sns-investment-01", scenarioVersion: 1 },
    "not json",
  ];
  for (const b of bad) assert.equal((await handleGameResult(post(b), kv)).status, 400);
  assert.equal(kv.store.size, 0);
});
