// シナリオの進行（選んだ選択肢IDの列から、表示する吹き出し・次の選択肢・結末を求める純粋関数）
// 採点は scoring.ts が行う。ここでは画面表示とふりかえりに必要な情報だけを組み立てる

import type { Choice, ChoiceNode, EndNode, Scenario } from "./types.ts";

export type ChatItem =
  | { kind: "them"; key: string; nodeId: string; from: "scammer" | "other"; name?: string; text: string }
  | { kind: "system"; key: string; nodeId: string; text: string }
  | { kind: "me"; key: string; choiceId: string; text: string };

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
}

/** 選択肢IDの列どおりにシナリオをたどる。存在しない選択肢があれば例外 */
export function walkScenario(scenario: Scenario, choiceIds: readonly string[]): Walk {
  const items: ChatItem[] = [];
  const visitedMessageIds: string[] = [];
  const answerAfter: Record<string, Choice> = {};
  let waiting: string[] = []; // 直前の選択以降に通過したメッセージノード
  const picks = [...choiceIds];
  let nodeId = scenario.startNodeId;

  for (let guard = 0; guard < 1000; guard += 1) {
    const node = scenario.nodes[nodeId];
    if (!node) throw new Error(`${scenario.id}: ノード ${nodeId} がありません`);
    if (node.type === "message") {
      visitedMessageIds.push(nodeId);
      waiting.push(nodeId);
      node.texts.forEach((text, i) => {
        const key = `${nodeId}:${i}`;
        if (node.from === "system") items.push({ kind: "system", key, nodeId, text });
        else items.push({ kind: "them", key, nodeId, from: node.from, name: i === 0 ? node.name : undefined, text });
      });
      nodeId = node.next;
      continue;
    }
    if (node.type === "end") {
      if (picks.length > 0) throw new Error(`${scenario.id}: 結末のあとに選択肢が残っています`);
      return { items, pending: null, end: node, visitedMessageIds, answerAfter };
    }
    const pickId = picks.shift();
    if (pickId === undefined) return { items, pending: node, end: null, visitedMessageIds, answerAfter };
    const choice = node.choices.find((c) => c.id === pickId);
    if (!choice) throw new Error(`${scenario.id}: ${nodeId} に選択肢 ${pickId} がありません`);
    for (const id of waiting) answerAfter[id] = choice;
    waiting = [];
    items.push({ kind: "me", key: `pick:${choice.id}`, choiceId: choice.id, text: choice.text });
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
