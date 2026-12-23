// 相手えらび・マッチング: 台本に partners があるシナリオで、導入とチャットのあいだにはさむ。
// えらんだ相手はプレイ中の状態としてだけ持ち、端末にもサーバーにも保存しない（匿名集計には相手のIDだけ送る）。

import { gameHash } from "../../../game/route.ts";
import type { Partner, Scenario } from "../../../game/types.ts";
import { Icon } from "../../components/icons.tsx";
import { GameProgress, type Progress } from "./GameProgress.tsx";

/** 相手えらびとマッチングで共通のヘッダー（やめる／練習モード／3本チャレンジの進捗） */
function PartnerHeader({ progress }: { progress?: Progress }) {
  return (
    <header className="game-header">
      <a className="game-header-action" href={gameHash()}>
        <Icon name="chevronLeft" size={20} />
        やめる
      </a>
      <span className="game-practice-chip">
        <Icon name="shield" size={18} />
        練習モード
      </span>
      {progress && <GameProgress progress={progress} />}
    </header>
  );
}

export function GamePartnerSelect({
  scenario,
  progress,
  onSelect,
}: {
  scenario: Scenario;
  progress?: Progress;
  onSelect: (partnerId: string) => void;
}) {
  return (
    <div className="game game-screen game-scene-app">
      <PartnerHeader progress={progress} />
      <div className="game-body">
        <h2 className="game-title">気になる相手をえらぼう</h2>
        <p className="game-lead">えらんだ相手から、メッセージが届きます。</p>
        <ul className="partner-grid">
          {(scenario.partners ?? []).map((p) => (
            <li key={p.id}>
              {/* カード全体が1つのボタン。写真は飾りとして扱い、名前などの文字で相手を伝える */}
              <button type="button" className="partner-card" onClick={() => onSelect(p.id)}>
                <span className="partner-photo">
                  <img src={p.profileImage} alt="" style={{ transform: `scale(${p.profileZoom ?? 1})` }} />
                </span>
                <span className="partner-card-body">
                  <span className="partner-name">
                    {p.name}・{p.age}
                  </span>
                  <span className="partner-job">{p.job}</span>
                  <span className="partner-bio">{p.bio}</span>
                  <span className="partner-interests">
                    {p.interests.map((word) => (
                      <span key={word} className="partner-interest">
                        {word}
                      </span>
                    ))}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function GameMatch({
  partner,
  progress,
  onNext,
}: {
  partner: Partner;
  progress?: Progress;
  onNext: () => void;
}) {
  return (
    <div className="game game-screen game-scene-app game-match">
      <PartnerHeader progress={progress} />
      <div className="game-body game-match-body">
        <h2 className="game-match-title">マッチしました！</h2>
        <span className="game-match-photo">
          <img src={partner.profileImage} alt="" />
        </span>
        <p className="game-match-name">
          {partner.name}・{partner.age}
        </p>
        <p className="game-match-text">{partner.name}さんも、あなたに「いいね」を送りました。</p>
      </div>
      <div className="game-footer">
        <button type="button" className="judge-button" onClick={onNext}>
          メッセージを見る
        </button>
      </div>
    </div>
  );
}
