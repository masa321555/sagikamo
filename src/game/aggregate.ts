// 匿名集計（体験機能）。送受信するのは〔シナリオID／版／選んだ選択肢ID／結末／ランク〕だけ。
// サーバー側は受け取った選択肢の列を自分でたどり直し、結末とランクは再計算した値を数える。

import { getScenario } from "./scenarios/index.ts";
import { scoreScenario, toRank } from "./scoring.ts";
import type { Outcome, Rank } from "./types.ts";

export interface AggregateRecord {
  scenarioId: string;
  scenarioVersion: number;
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
  try {
    const result = scoreScenario(scenario, { scenarioId: scenario.id, scenarioVersion: scenario.version, choiceIds });
    // 結末に着いたあとに余分な選択肢が付いている場合も不正として扱う
    if (result.turns !== choiceIds.length) return null;
    return {
      scenarioId: scenario.id,
      scenarioVersion: scenario.version,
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
    ...rec.choiceIds.map((id) => `${base}:choice:${id}`),
    `${base}:outcome:${rec.outcome}`,
    `${base}:rank:${rec.rank}`,
  ];
}
