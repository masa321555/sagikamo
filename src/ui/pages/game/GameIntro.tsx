// シナリオ導入: 状況説明と3つの約束（選んで進める／時間制限なし／練習用の再現で、実在の機関とは関係ない）

import { DIFFICULTY_LABELS, channelLabelOf } from "../../../game/catalog.ts";
import { gameHash } from "../../../game/route.ts";
import type { Scenario } from "../../../game/types.ts";
import { Icon } from "../../components/icons.tsx";
import { GameProgress, type Progress } from "./GameProgress.tsx";

// 電話のシナリオは「メッセージ」ではないので、説明とボタンの言い方を変える
const PHONE_COPY = {
  how: "かかってきた電話に、あなたならどう対応するかをえらんで進めます。",
  start: "はじめる",
};
const MESSAGE_COPY = {
  how: "届いたメッセージに、あなたならどう返すかをえらんで進めます。",
  start: "メッセージを開く",
};
// 台本には実在の機関名（警視庁、金融庁など）が出てくるので、「すべて架空」とは書かない。全シナリオで同じ文言にする
export const FICTION_NOTE = "これは練習用の再現です。登場する人物は架空で、実在の機関とは関係ありません。";

export function GameIntro({
  scenario,
  progress,
  onStart,
}: {
  scenario: Scenario;
  /** 3本チャレンジ中だけ渡す（ヘッダー右端に「1 / 3」を出す） */
  progress?: Progress;
  onStart: () => void;
}) {
  const copy = scenario.channel === "phone" ? PHONE_COPY : MESSAGE_COPY;
  // 台本に partners があるシナリオは、このあと相手えらびへ進む
  const startLabel = scenario.partners?.length ? "相手をえらぶ" : copy.start;
  return (
    <div className="game game-screen">
      <header className="game-header">
        <a className="game-header-action" href={gameHash()}>
          <Icon name="chevronLeft" size={20} />
          やめる
        </a>
        {progress && <GameProgress progress={progress} bar />}
      </header>
      <div className="game-body">
        <span className="game-chip">{scenario.category}</span>
        <h2 className="game-title">{scenario.title}</h2>
        <p className="game-meta">
          {channelLabelOf(scenario)}・むずかしさ {DIFFICULTY_LABELS[scenario.difficulty]}
        </p>

        <div className="card">
          <p className="game-card-label">こんな場面です</p>
          <p className="game-card-text">{scenario.intro}</p>
        </div>

        <ul className="game-notes">
          <li>
            <Icon name={scenario.channel === "phone" ? "phone" : "chat"} size={24} />
            <span>{copy.how}</span>
          </li>
          <li>
            <Icon name="clock" size={24} />
            <span>時間制限はありません。いつでも中断できます。</span>
          </li>
          <li>
            <Icon name="shield" size={24} />
            <span>{FICTION_NOTE}</span>
          </li>
        </ul>
      </div>
      <div className="game-footer">
        <button type="button" className="judge-button" onClick={onStart}>
          {startLabel}
        </button>
      </div>
    </div>
  );
}
