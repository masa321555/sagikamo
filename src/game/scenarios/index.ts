// シナリオの登録簿。台本は静的JSON（文面は変更しない。scoreRange は validate.mjs --write が書き込む）
// 画面（src/ui/pages/game）と集計API（workers/game.ts）の両方から参照する。
// 並び順が、そのまま体験トップの表示順になる

import policeImpersonation01 from "./police-impersonation-01.json";
import snsInvestment01 from "./sns-investment-01.json";
import snsRomance01 from "./sns-romance-01.json";
import type { Scenario } from "../types.ts";

export const SCENARIOS: readonly Scenario[] = [
  snsInvestment01 as unknown as Scenario,
  policeImpersonation01 as unknown as Scenario,
  snsRomance01 as unknown as Scenario,
];

export function getScenario(id: string): Scenario | null {
  return SCENARIOS.find((s) => s.id === id) ?? null;
}

/** 3本チャレンジの出題順（固定）。本数は route.ts の CHALLENGE_LENGTH と揃える */
export const CHALLENGE_SCENARIO_IDS: readonly string[] = [
  "sns-investment-01",
  "police-impersonation-01",
  "sns-romance-01",
];
