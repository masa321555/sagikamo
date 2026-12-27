// 相手をえらぶシナリオ（修正指示書03）の単体テスト: 差し込み・雑談パート・親密度・画像・見た目の切り替え・ルート
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { getScenario, SCENARIOS } from "./scenarios/index.ts";
import { fillText, scoreScenario, toAggregatePayload, toRank } from "./scoring.ts";
import { fillScenario, findPartner, imageSrc, sceneOf, walkScenario } from "./play.ts";
import { challengeHash, gameHash, isBareGameView, parseGameRoute } from "./routeParse.ts";

const romance = getScenario("sns-romance-01")!;
const aoi = findPartner(romance, "aoi")!;
const minami = findPartner(romance, "minami")!;
const PRE = ["cp1a", "cp2a", "cp3a"];
const VICTIM = [...PRE, "c1a", "c2a", "c3a", "c4a", "c5a", "c6a"];

test("差し込み: {name} と {me} を、えらんだ相手の名前と一人称に置き換える", () => {
  assert.equal(fillText("{name}です。{me}も好きです。{name}より", { name: "アオイ", firstPerson: "私" }), "アオイです。私も好きです。アオイより");
  assert.equal(fillText("{name}です", { name: "ハルト", firstPerson: "僕" }), "ハルトです");
  // 相手がない場合は文字列を変えない
  assert.equal(fillText("{name}です。{me}も"), "{name}です。{me}も");
  assert.equal(fillText("差し込みのない文", { name: "アオイ", firstPerson: "私" }), "差し込みのない文");
});

test("差し込み: 置き換えた台本には、どの相手でも { } が残らない（元の台本は変えない）", () => {
  for (const partner of romance.partners ?? []) {
    const filled = fillScenario(romance, partner);
    const shown = JSON.stringify([filled.intro, filled.title, filled.scammer, filled.nodes, filled.review]);
    // JSON の構造としての { は直後が " になるので、差し込み（{name} など）だけがこの形に当てはまる
    assert.equal((shown.match(/\{[^}"]*\}/g) ?? []).length, 0, partner.id);
    assert.ok(!shown.includes("{name}") && !shown.includes("{me}"), partner.id);
    assert.equal(filled.scammer.name, partner.name);
    assert.ok(filled.review.reveal?.[0].startsWith(`${partner.name}のプロフィール写真も`));
  }
  // 元の台本は差し込み前のまま
  assert.equal(romance.scammer.name, "{name}");
  // 相手がない場合は、同じ台本をそのまま返す
  assert.equal(fillScenario(romance, null), romance);
});

test("差し込み: 会話・結末に、えらんだ相手の名前が入る", () => {
  for (const partner of [aoi, minami]) {
    const walk = walkScenario(fillScenario(romance, partner), VICTIM);
    const first = walk.items.find((i) => i.kind === "them");
    assert.equal(first?.kind === "them" ? first.text : "", `はじめまして、${partner.name}です！マッチありがとうございます😊`);
    assert.ok(walk.end?.text.includes(`やがて${partner.name}とは連絡が取れなくなった`));
  }
});

test("相手: 台本にあるIDだけを相手として扱う", () => {
  assert.equal(aoi.name, "アオイ");
  assert.equal(minami.name, "ミナミ");
  assert.equal(findPartner(romance, "nobody"), null);
  assert.equal(findPartner(romance, null), null);
  assert.equal(findPartner(getScenario("sns-investment-01")!, "aoi"), null);
});

test("雑談パート: どの選択肢をえらんでも、点数・ランク・えらんだ回数が変わらない", () => {
  const tail = ["c1a", "c2a", "c3b", "c4c"];
  const seen = new Set<string>();
  for (const a of ["cp1a", "cp1b", "cp1c"]) {
    for (const b of ["cp2a", "cp2b", "cp2c"]) {
      for (const c of ["cp3a", "cp3b", "cp3c"]) {
        const r = scoreScenario(romance, { scenarioId: romance.id, scenarioVersion: romance.version, choiceIds: [a, b, c, ...tail] });
        seen.add([r.rawScore, r.normalized, toRank(r.normalized), r.outcome, r.turns, r.affinity].join("/"));
        // 雑談パートの「話を続ける」は、行動の集計にも数えない（c3b の1回だけ）
        assert.equal(r.actionCounts.engage, 1);
      }
    }
  }
  assert.deepEqual([...seen], ["1/82/A/safe/4/55"]);
});

test("親密度: 雑談のあと30%、最後まで従うと100%で止まる。相手をえらばないシナリオは0", () => {
  assert.equal(walkScenario(romance, []).affinity, 0);
  assert.equal(walkScenario(romance, PRE).affinity, 30);
  assert.equal(walkScenario(romance, VICTIM).affinity, 100);
  // えらんだ回数は、雑談パートを数えない
  assert.equal(walkScenario(romance, PRE).turns, 0);
  assert.equal(walkScenario(romance, VICTIM).turns, 6);
  for (const sc of SCENARIOS.filter((s) => !s.partners)) {
    // どの選択肢にも親密度の増分がない
    for (const node of Object.values(sc.nodes)) {
      if (node.type === "choice") for (const c of node.choices) assert.equal(c.affinity, undefined, `${sc.id} ${c.id}`);
    }
  }
});

test("画像: 場面の文をすべて出したあとに届き、キーから配信パスを引ける", () => {
  const items = walkScenario(romance, [...PRE, "c1a", "c2b"]).items;
  const images = items.filter((i) => i.kind === "image");
  assert.deepEqual(images.map((i) => (i.kind === "image" ? `${i.nodeId}:${i.imageKey}` : "")), [
    "p2:photo.morning",
    "p4:photo.lunch",
    "m2x:partner.selfie",
  ]);
  // 画像は、同じ場面の最後の文の直後に並ぶ
  const at = items.findIndex((i) => i.kind === "image" && i.nodeId === "m2x");
  const before = items[at - 1];
  assert.equal(before.kind === "them" ? before.text : "", "そのかわり、今日の写真を送るね。");
  assert.equal(imageSrc(romance, aoi, "partner.selfie"), "/game/partners/aoi-selfie.jpg");
  assert.equal(imageSrc(romance, minami, "partner.selfie"), "/game/partners/minami-selfie.jpg");
  assert.equal(imageSrc(romance, minami, "partner.profile"), "/game/partners/minami-profile.jpg");
  // 景色と昼食の写真は相手ごと。相手ごとの画像がない場合は、シナリオ共通の画像を使う
  assert.equal(imageSrc(romance, aoi, "photo.morning"), "/game/partners/aoi-morning.jpg");
  assert.equal(imageSrc(romance, aoi, "photo.lunch"), "/game/partners/aoi-lunch.jpg");
  assert.equal(imageSrc(romance, minami, "photo.morning"), "/game/partners/minami-morning.jpg");
  assert.equal(imageSrc(romance, minami, "photo.lunch"), "/game/partners/minami-lunch.jpg");
  assert.equal(imageSrc(romance, { ...aoi, assets: undefined }, "photo.morning"), "/game/partners/photo-morning.jpg");
  assert.equal(imageSrc(romance, null, "photo.lunch"), "/game/partners/photo-lunch.jpg");
  // 台本が指す写真のファイルが、写真置き場にある
  for (const p of romance.partners ?? []) {
    for (const path of [p.profileImage, p.selfieImage, ...Object.values(p.assets ?? {})]) {
      assert.ok(existsSync(new URL(`./public${path}`, import.meta.url)), path);
    }
  }
  assert.equal(imageSrc(romance, aoi, "unknown"), null);
  assert.equal(imageSrc(romance, null, "partner.selfie"), null);
});

test("見た目: アプリ風で始まり、LINEに移る場面のト書きを出したあとに切り替わる", () => {
  const items = walkScenario(romance, [...PRE, "c1a"]).items;
  const at = items.findIndex((i) => i.kind === "system" && i.nodeId === "m2");
  assert.ok(at > 0);
  assert.equal(sceneOf(romance, []), "app");
  assert.equal(sceneOf(romance, items.slice(0, at)), "app");
  // ト書きだけが出ているあいだは、まだアプリ風のまま
  assert.equal(sceneOf(romance, items.slice(0, at + 1)), "app");
  // 次の吹き出しが出たら、メッセージアプリ風になる
  assert.equal(sceneOf(romance, items.slice(0, at + 2)), "line");
  assert.equal(sceneOf(romance, items), "line");
  // 吹き出しごとの見た目: 切り替え前に送った返信はアプリ風のまま
  assert.deepEqual([...new Set(items.slice(0, at).map((i) => i.scene))], ["app"]);
  assert.deepEqual([...new Set(items.slice(at).map((i) => i.scene))], ["line"]);
  // 相手をえらばないシナリオは、ずっとメッセージアプリ風（これまでの見た目）
  const investment = getScenario("sns-investment-01")!;
  assert.equal(sceneOf(investment, walkScenario(investment, ["c1a"]).items), "line");
});

test("ふりかえり: 写真が届く場面（m2x）も、直後の選択でタグが決まる", () => {
  const walk = walkScenario(romance, [...PRE, "c1a", "c2b", "c2xb"]);
  assert.equal(walk.answerAfter.m2x?.id, "c2xb");
  // 雑談パートの場面は、ふりかえりのカードの対象にしない
  const reviewNodes = romance.review.points.map((p) => p.nodeId);
  assert.ok(reviewNodes.every((id) => !id.startsWith("p")));
  assert.equal(romance.review.reveal?.length, 3);
});

test("集計データ: 相手のIDを含め、相手をえらばないシナリオは null にする", () => {
  const log = { scenarioId: romance.id, scenarioVersion: romance.version, partnerId: "minami", choiceIds: [...PRE, "c1b", "c1xb"] };
  const payload = toAggregatePayload(romance, log, scoreScenario(romance, log));
  assert.deepEqual(payload, {
    scenarioId: "sns-romance-01",
    scenarioVersion: 3,
    partnerId: "minami",
    choiceIds: [...PRE, "c1b", "c1xb"],
    outcome: "safe",
    rank: "S",
  });
  const investment = getScenario("sns-investment-01")!;
  const log2 = { scenarioId: investment.id, scenarioVersion: investment.version, choiceIds: ["c1c"] };
  assert.equal(toAggregatePayload(investment, log2, scoreScenario(investment, log2)).partnerId, null);
});

test("ルート: 相手えらびとマッチングのハッシュを解釈する（どちらもヘッダー・フッターなし）", () => {
  assert.deepEqual(parseGameRoute("#/game/sns-romance-01/partner"), { view: "partner", scenarioId: "sns-romance-01", challenge: null });
  assert.deepEqual(parseGameRoute("#/game/sns-romance-01/match"), { view: "match", scenarioId: "sns-romance-01", challenge: null });
  assert.deepEqual(parseGameRoute("#/game/challenge/3/partner"), { view: "partner", scenarioId: null, challenge: 3 });
  assert.deepEqual(parseGameRoute("#/game/challenge/3/match"), { view: "match", scenarioId: null, challenge: 3 });
  assert.equal(gameHash("sns-romance-01", "partner"), "#/game/sns-romance-01/partner");
  assert.equal(challengeHash(3, "match"), "#/game/challenge/3/match");
  assert.equal(isBareGameView("partner"), true);
  assert.equal(isBareGameView("match"), true);
  assert.equal(isBareGameView("top"), false);
  assert.equal(isBareGameView("result"), false);
});
