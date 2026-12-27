// シナリオの進行（選んだ選択肢IDの列から、表示する吹き出し・次の選択肢・結末を求める純粋関数）
// 採点は scoring.ts が行う。ここでは画面表示とふりかえりに必要な情報だけを組み立てる

import { fillText } from "./scoring.ts";
import type { Choice, ChoiceNode, EndNode, Partner, Scenario, ScenarioNode, Scene } from "./types.ts";

/** 吹き出し1つ分。scene は、その吹き出しが出た時点の画面の見た目（アプリ風／メッセージアプリ風） */
export type ChatItem =
  | { kind: "them"; key: string; nodeId: string; scene: Scene; from: "scammer" | "other"; name?: string; text: string }
  | { kind: "system"; key: string; nodeId: string; scene: Scene; text: string }
  /** 相手から届いた画像。imageKey は partner.profile / partner.selfie / Scenario.assets のキー */
  | { kind: "image"; key: string; nodeId: string; scene: Scene; imageKey: string }
  | { kind: "me"; key: string; scene: Scene; choiceId: string; text: string };

export interface Walk {
  /** 表示順の吹き出し */
  items: ChatItem[];
  /** 次に答える選択肢（結末に着いたら null） */
  pending: ChoiceNode | null;
  /** 着いた結末（まだなら null） */
  end: EndNode | null;
  /** 通過したメッセージノードのID（通過順） */
  visitedMessageIds: string[];
  /** メッセージノードID → その直後に答えた選択肢 */
  answerAfter: Record<string, Choice>;
  /** ここまでに答えた選択の回数（雑談パートは数えない） */
  turns: number;
  /** 親密度メーターの値（えらんだ選択肢の affinity の合計。上限100。採点には使わない） */
  affinity: number;
}

/** 選択肢IDの列どおりにシナリオをたどる。存在しない選択肢があれば例外 */
export function walkScenario(scenario: Scenario, choiceIds: readonly string[]): Walk {
  const items: ChatItem[] = [];
  const visitedMessageIds: string[] = [];
  const answerAfter: Record<string, Choice> = {};
  let waiting: string[] = []; // 直前の選択以降に通過したメッセージノード
  const picks = [...choiceIds];
  let nodeId = scenario.startNodeId;
  let scene: Scene = scenario.startScene ?? "line";
  let turns = 0;
  let affinitySum = 0;
  const done = () => ({ visitedMessageIds, answerAfter, turns, affinity: Math.min(affinitySum, 100) });

  for (let guard = 0; guard < 1000; guard += 1) {
    const node = scenario.nodes[nodeId];
    if (!node) throw new Error(`${scenario.id}: ノード ${nodeId} がありません`);
    if (node.type === "message") {
      visitedMessageIds.push(nodeId);
      waiting.push(nodeId);
      // 見た目が切り替わる場面は、その場面の最初の吹き出しから新しい見た目として扱う
      if (node.scene) scene = node.scene;
      const here = scene;
      const id = nodeId;
      node.texts.forEach((text, i) => {
        const key = `${id}:${i}`;
        if (node.from === "system") items.push({ kind: "system", key, nodeId: id, scene: here, text });
        else items.push({ kind: "them", key, nodeId: id, scene: here, from: node.from, name: i === 0 ? node.name : undefined, text });
      });
      // 画像は、その場面の文をすべて出したあとに届く
      (node.images ?? []).forEach((imageKey, i) => {
        items.push({ kind: "image", key: `${id}:image:${i}`, nodeId: id, scene: here, imageKey });
      });
      nodeId = node.next;
      continue;
    }
    if (node.type === "end") {
      if (picks.length > 0) throw new Error(`${scenario.id}: 結末のあとに選択肢が残っています`);
      return { items, pending: null, end: node, ...done() };
    }
    const pickId = picks.shift();
    if (pickId === undefined) return { items, pending: node, end: null, ...done() };
    const choice = node.choices.find((c) => c.id === pickId);
    if (!choice) throw new Error(`${scenario.id}: ${nodeId} に選択肢 ${pickId} がありません`);
    for (const id of waiting) answerAfter[id] = choice;
    waiting = [];
    if (!node.prologue) turns += 1;
    affinitySum += choice.affinity ?? 0;
    items.push({ kind: "me", key: `pick:${choice.id}`, scene, choiceId: choice.id, text: choice.text });
    nodeId = choice.next;
  }
  throw new Error(`${scenario.id}: シナリオが長すぎます`);
}

export type ReviewTag = "fell" | "waited" | "spotted";

/** ふりかえりのタグ: 直後に答えた選択肢の点数で決める（マイナス＝のってしまった／0＝様子見した／プラス＝見抜けた） */
export function reviewTag(choice: Choice): ReviewTag {
  if (choice.score < 0) return "fell";
  return choice.score === 0 ? "waited" : "spotted";
}

export interface Speaker {
  name: string;
  role: string | null;
}

/**
 * 電話のシナリオのヘッダーに出す「いま話している相手」。
 * まだ誰も話していなければ null（＝着信中。出る前に相手の名前や肩書きを見せない）。
 * 途中で話し手が代わったら（転送など）、代わった相手を返す。
 * 第三者の表示名が「名前（説明）」の形なら、名前と説明に分ける。
 */
export function currentSpeaker(scenario: Scenario, shown: readonly ChatItem[]): Speaker | null {
  let speaker: Speaker | null = null;
  for (const item of shown) {
    if (item.kind !== "them") continue;
    if (item.from === "scammer") {
      speaker = { name: scenario.scammer.name, role: scenario.scammer.role };
    } else if (item.name) {
      const m = /^(.+?)（(.+)）$/.exec(item.name);
      speaker = m ? { name: m[1], role: m[2] } : { name: item.name, role: null };
    }
  }
  return speaker;
}

/** えらんだ相手（partners のないシナリオ、えらぶ前、知らないIDは null） */
export function findPartner(scenario: Scenario, partnerId: string | null | undefined): Partner | null {
  if (!partnerId) return null;
  return scenario.partners?.find((p) => p.id === partnerId) ?? null;
}

/**
 * 台本の文中の {name} {me} を、えらんだ相手の名前と一人称に置き換えた台本を返す（元の台本は変えない）。
 * 画面に出す文はすべてこの台本から読むことで、置き換え前の {name} が表示されないようにする。
 * 対象: メッセージの文、選択肢の文、結末の文、種明かし、ふりかえりの見出しと本文、アドバイス、相手の表示名。
 */
export function fillScenario(scenario: Scenario, partner: Partner | null): Scenario {
  if (!partner) return scenario;
  const fill = (text: string) => fillText(text, partner);
  const nodes: Record<string, ScenarioNode> = {};
  for (const [id, node] of Object.entries(scenario.nodes)) {
    if (node.type === "message") nodes[id] = { ...node, texts: node.texts.map(fill) };
    else if (node.type === "choice") nodes[id] = { ...node, choices: node.choices.map((c) => ({ ...c, text: fill(c.text) })) };
    else nodes[id] = { ...node, text: fill(node.text) };
  }
  return {
    ...scenario,
    scammer: { ...scenario.scammer, name: fill(scenario.scammer.name) },
    nodes,
    review: {
      ...scenario.review,
      reveal: scenario.review.reveal?.map(fill),
      points: scenario.review.points.map((p) => ({ ...p, title: fill(p.title), body: fill(p.body) })),
      advice: fill(scenario.review.advice),
    },
  };
}

/** 画像キーを配信パスに直す。partner.profile / partner.selfie はえらんだ相手の写真、それ以外は台本の assets */
export function imageSrc(scenario: Scenario, partner: Partner | null, imageKey: string): string | null {
  if (imageKey === "partner.profile") return partner?.profileImage ?? null;
  if (imageKey === "partner.selfie") return partner?.selfieImage ?? null;
  // 相手ごとの画像があればそれを、なければシナリオ共通の画像を使う
  return partner?.assets?.[imageKey] ?? scenario.assets?.[imageKey] ?? null;
}

/**
 * 画面全体（ヘッダーや背景）の見た目。切り替わる場面のト書きを見せてから配色を変えるため、
 * 切り替えの場面の次の吹き出しが出た時点で新しい見た目にする。
 */
export function sceneOf(scenario: Scenario, shown: readonly ChatItem[]): Scene {
  let scene: Scene = scenario.startScene ?? "line";
  for (let i = 0; i < shown.length; i += 1) {
    const item = shown[i];
    if (item.scene === scene) continue;
    // 見た目が変わる場面に入った。同じ場面の吹き出し（ト書き）だけが出ているあいだは、前の見た目のままにする
    const nodeId = item.kind === "me" ? null : item.nodeId;
    const movedOn = shown.slice(i + 1).some((x) => x.kind === "me" || x.nodeId !== nodeId);
    if (!movedOn) break;
    scene = item.scene;
  }
  return scene;
}
