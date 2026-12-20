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

test("集計API: 3本目のシナリオ（SNS型ロマンス詐欺）も同じ形で数える", async () => {
  const kv = fakeKv();
  const body = { scenarioId: "sns-romance-01", scenarioVersion: 2, choiceIds: ["c1b", "c1xb"] };
  assert.equal((await handleGameResult(post(body), kv)).status, 200);
  assert.deepEqual(Object.fromEntries(kv.store), {
    "game:sns-romance-01:v2:choice:c1b": "1",
    "game:sns-romance-01:v2:choice:c1xb": "1",
    "game:sns-romance-01:v2:outcome:safe": "1",
    "game:sns-romance-01:v2:rank:S": "1",
  });
  // 途中までの経路は受け付けない
  const partial = { scenarioId: "sns-romance-01", scenarioVersion: 2, choiceIds: ["c1a", "c2a"] };
  assert.equal((await handleGameResult(post(partial), fakeKv())).status, 400);
});

test("集計API: 版2で追加した選択肢 c4c を含む経路を数え、版1として送られたものは400", async () => {
  const kv = fakeKv();
  const body = { scenarioId: "sns-romance-01", scenarioVersion: 2, choiceIds: ["c1a", "c2a", "c3b", "c4c"] };
  assert.equal((await handleGameResult(post(body), kv)).status, 200);
  assert.deepEqual(Object.fromEntries(kv.store), {
    "game:sns-romance-01:v2:choice:c1a": "1",
    "game:sns-romance-01:v2:choice:c2a": "1",
    "game:sns-romance-01:v2:choice:c3b": "1",
    "game:sns-romance-01:v2:choice:c4c": "1",
    "game:sns-romance-01:v2:outcome:safe": "1",
    "game:sns-romance-01:v2:rank:A": "1",
  });
  const old = { scenarioId: "sns-romance-01", scenarioVersion: 1, choiceIds: ["c1b", "c1xb"] };
  const kvOld = fakeKv();
  assert.equal((await handleGameResult(post(old), kvOld)).status, 400);
  assert.equal(kvOld.store.size, 0);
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
