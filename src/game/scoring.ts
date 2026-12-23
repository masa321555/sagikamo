import type {
  ActionType, GameResult, PlayLog, PsychTag, Rank, Scenario, ScenarioResult,
} from './types.ts';

/** ランクの下限スコア（0〜100）。テストプレイの分布を見て調整する */
export const RANK_THRESHOLDS: [Rank, number][] = [
  ['S', 85], ['A', 70], ['B', 50], ['C', 30], ['D', 0],
];

/** ランク表示名。行政向けトライアルでは formal に切り替える */
export const RANK_LABELS = {
  playful: { S: '鉄壁カモ', A: '用心カモ', B: 'ふつうのカモ', C: '狙われカモ', D: '危ないカモ' },
  formal: { S: 'とてもだまされにくい', A: 'だまされにくい', B: '標準', C: '注意が必要', D: '特に注意が必要' },
} as const;

export const WEAKNESS_LABELS: Record<PsychTag, string> = {
  urgency: '「今だけ」「急いで」に弱いタイプ',
  authority: '肩書きや公的機関の名前に弱いタイプ',
  greed: '「もうかる」「お得」に弱いタイプ',
  affection: '好意や親しさに弱いタイプ',
  fear: '不安をあおられると弱いタイプ',
};

/** プレイ記録をたどって1シナリオを採点する */
export function scoreScenario(scenario: Scenario, log: PlayLog): ScenarioResult {
  if (!scenario.scoreRange) throw new Error(`${scenario.id}: scoreRange がありません（validate.mjs を実行）`);
  const tagCounts: Partial<Record<PsychTag, number>> = {};
  const actionCounts: Partial<Record<ActionType, number>> = {};
  let rawScore = 0;
  let turns = 0;
  let affinity = 0;
  let nodeId = scenario.startNodeId;
  const picks = [...log.choiceIds];

  for (;;) {
    const node = scenario.nodes[nodeId];
    if (!node) throw new Error(`${scenario.id}: ノード ${nodeId} がありません`);
    if (node.type === 'message') { nodeId = node.next; continue; }
    if (node.type === 'end') {
      const { min, max } = scenario.scoreRange;
      let normalized = Math.round(((rawScore - min) / (max - min)) * 100);
      // 最後までだまされた場合は、途中の点数にかかわらず C 相当を上限にする
      if (node.outcome === 'victim') normalized = Math.min(normalized, 49);
      // お金を渡してから気づいた場合は B 相当を上限にする
      if (node.outcome === 'narrow') normalized = Math.min(normalized, 69);
      return { scenarioId: scenario.id, outcome: node.outcome, rawScore, normalized, turns, affinity: Math.min(affinity, 100), tagCounts, actionCounts };
    }
    const pickId = picks.shift();
    const choice = node.choices.find((c) => c.id === pickId);
    if (!choice) throw new Error(`${scenario.id}: ${nodeId} に選択肢 ${pickId} がありません`);
    rawScore += choice.score;
    affinity += choice.affinity ?? 0;
    // 雑談パートは、えらんだ回数と行動の集計に数えない
    if (!node.prologue) {
      turns += 1;
      actionCounts[choice.action] = (actionCounts[choice.action] ?? 0) + 1;
    }
    if (choice.score < 0 && choice.tag) tagCounts[choice.tag] = (tagCounts[choice.tag] ?? 0) + 1;
    nodeId = choice.next;
  }
}

export function toRank(score: number): Rank {
  return RANK_THRESHOLDS.find(([, min]) => score >= min)![0];
}

/** 台本の {name} {me} を、えらんだ相手の情報に置き換える */
export function fillText(text: string, partner?: { name: string; firstPerson: string }): string {
  if (!partner) return text;
  return text.replaceAll('{name}', partner.name).replaceAll('{me}', partner.firstPerson);
}

/** 複数シナリオの結果をまとめて総合成績にする */
export function scoreGame(results: ScenarioResult[]): GameResult {
  const score = Math.round(results.reduce((s, r) => s + r.normalized, 0) / results.length);
  const totals = new Map<PsychTag, number>();
  for (const r of results) {
    for (const [tag, n] of Object.entries(r.tagCounts) as [PsychTag, number][]) {
      totals.set(tag, (totals.get(tag) ?? 0) + n);
    }
  }
  const weakness = [...totals.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return { rank: toRank(score), score, weakness, scenarios: results };
}

/** サーバーへ送る匿名集計データ。個人を特定できる情報は含めない */
export function toAggregatePayload(scenario: Scenario, log: PlayLog, result: ScenarioResult) {
  return {
    scenarioId: scenario.id,
    scenarioVersion: scenario.version,
    partnerId: log.partnerId ?? null,
    choiceIds: log.choiceIds,
    outcome: result.outcome,
    rank: toRank(result.normalized),
  };
}
