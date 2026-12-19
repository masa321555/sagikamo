// 匿名集計の送信（成績画面の表示時に1回）。失敗しても画面には影響させない。

import { toAggregatePayload } from "./scoring.ts";
import type { PlayLog, Scenario, ScenarioResult } from "./types.ts";

export function postGameResult(scenario: Scenario, log: PlayLog, result: ScenarioResult): void {
  try {
    void fetch("/api/game/result", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toAggregatePayload(scenario, log, result)),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // 送信できなくても何もしない
  }
}
