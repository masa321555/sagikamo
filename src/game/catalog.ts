// 体験トップに並べる表示用の定義（ラベル類）。台本の文面はシナリオJSON側にあり、ここでは変更しない。

import techniquesConfig from "../../data/config/techniques.json";
import type { Channel, Outcome, PsychTag, Scenario } from "./types.ts";

export const CHANNEL_LABELS: Record<Channel, string> = {
  line: "LINE",
  sms: "SMS",
  dm: "SNSのDM",
  phone: "電話",
  mail: "メール",
};

/** 一覧と導入に出す種別の表示名。台本に channelLabel があればそれを優先する */
export function channelLabelOf(scenario: Pick<Scenario, "channel" | "channelLabel">): string {
  return scenario.channelLabel ?? CHANNEL_LABELS[scenario.channel];
}

export const DIFFICULTY_LABELS: Record<Scenario["difficulty"], string> = {
  1: "やさしい",
  2: "ふつう",
  3: "むずかしい",
};

/** 5つの心理の表示名（成績の棒グラフ。並び順もこのとおり） */
export const PSYCH_LABELS: [PsychTag, string][] = [
  ["greed", "お得感"],
  ["urgency", "焦り"],
  ["authority", "権威"],
  ["affection", "好意"],
  ["fear", "恐怖"],
];

export const OUTCOME_DISPLAY: Record<Outcome, { label: string; short: string; headline: string }> = {
  safe: { label: "結果：被害なし", short: "被害なし", headline: "だまされずに、離れられた。" },
  narrow: { label: "結果：途中で気づいた", short: "途中で気づいた", headline: "途中で気づいて、止められた。" },
  victim: { label: "結果：被害あり", short: "被害あり", headline: "最後まで、だまされてしまった。" },
};

function techniqueName(id: string): string | null {
  const list = (techniquesConfig as unknown as { techniques: { id: string; name: string }[] }).techniques;
  return list.find((t) => t.id === id)?.name ?? null;
}

/**
 * 準備中の手口（押せない行として表示する）。プレイできるようになった手口はここから外し、scenarios/index.ts に登録する。
 * 名称は公表分類に揃える（CLAUDE.md ルール7）。図鑑にある手口は techniques.json の名称をそのまま使い、
 * 図鑑にないもの（フィッシング）は警察庁の公表資料での呼び方にする。
 */
export const COMING_SOON: string[] = [
  "フィッシング",
  techniqueName("yami_baito"),
].filter((n): n is string => n !== null);
