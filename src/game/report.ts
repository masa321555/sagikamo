// 匿名集計の送信（1本プレイは成績画面の表示時に1回、3本チャレンジはシナリオを1本終えるごとに1回）。
// 送る内容はどちらも同じで、シナリオ1本分だけ。3本チャレンジの総合成績は送らない。失敗しても画面には影響させない。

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
