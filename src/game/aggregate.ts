// 匿名集計（体験機能）。送受信するのは〔シナリオID／版／えらんだ相手のID／選んだ選択肢ID／結末／ランク〕だけ。
// サーバー側は受け取った選択肢の列を自分でたどり直し、結末とランクは再計算した値を数える。
// 相手のIDは台本の partners にある分類ID（aoi など）で、プレイした人の情報ではない。

import { walkScenario } from "./play.ts";
import { getScenario } from "./scenarios/index.ts";
import { scoreScenario, toRank } from "./scoring.ts";
import type { Outcome, Rank } from "./types.ts";

export interface AggregateRecord {
  scenarioId: string;
  scenarioVersion: number;
  /** えらんだ相手のID（partners のないシナリオは null） */
  partnerId: string | null;
  choiceIds: string[];
  outcome: Outcome;
  rank: Rank;
}

const MAX_CHOICES = 50;

/** 受信内容を検証する。既知のシナリオ・既知の選択肢で、結末まで正しくたどれるものだけ受け付ける */
export function validateAggregatePayload(body: unknown): AggregateRecord | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.scenarioId !== "string" || typeof b.scenarioVersion !== "number") return null;
  if (!Array.isArray(b.choiceIds) || b.choiceIds.length === 0 || b.choiceIds.length > MAX_CHOICES) return null;
  if (!b.choiceIds.every((c): c is string => typeof c === "string")) return null;
  const scenario = getScenario(b.scenarioId);
  if (!scenario || scenario.version !== b.scenarioVersion) return null;
  const choiceIds = b.choiceIds as string[];
  // 相手のID: partners があるシナリオでは台本にあるIDが必須。ないシナリオでは null（または項目なし）だけ受け付ける
  const partnerId = b.partnerId ?? null;
  if (scenario.partners?.length) {
    if (typeof partnerId !== "string" || !scenario.partners.some((p) => p.id === partnerId)) return null;
  } else if (partnerId !== null) {
    return null;
  }
  try {
    // 雑談パートの選択肢も含めて、結末まで正しくたどれることを確かめる（結末のあとに余分な選択肢があれば例外）
    if (!walkScenario(scenario, choiceIds).end) return null;
    const result = scoreScenario(scenario, { scenarioId: scenario.id, scenarioVersion: scenario.version, choiceIds });
    return {
      scenarioId: scenario.id,
      scenarioVersion: scenario.version,
      partnerId: partnerId as string | null,
      choiceIds,
      outcome: result.outcome,
      rank: toRank(result.normalized),
    };
  } catch {
    return null;
  }
}

/** KVカウンターのキー（個人や端末を示す値は含めない） */
export function aggregateKeys(rec: AggregateRecord): string[] {
  const base = `game:${rec.scenarioId}:v${rec.scenarioVersion}`;
  return [
    ...(rec.partnerId ? [`${base}:partner:${rec.partnerId}`] : []),
    ...rec.choiceIds.map((id) => `${base}:choice:${id}`),
    `${base}:outcome:${rec.outcome}`,
    `${base}:rank:${rec.rank}`,
  ];
}
