// 体験トップ: 3本チャレンジの入口と、シナリオ一覧（プレイできるものを先に並べ、ほかは「準備中」として押せない行で表示）

import { useState } from "react";
import { COMING_SOON, DIFFICULTY_LABELS, channelLabelOf } from "../../../game/catalog.ts";
import { CHALLENGE_LENGTH, challengeHash, gameHash } from "../../../game/route.ts";
import { SCENARIOS } from "../../../game/scenarios/index.ts";
import { loadChallenge, loadResults } from "../../../game/storage.ts";
import { Icon } from "../../components/icons.tsx";

export function GameTop() {
  const [saved] = useState(() => loadResults());
  const [lastChallenge] = useState(() => loadChallenge());

  return (
    <div className="game">
      <h2 className="game-title">詐欺を、安全に体験する。</h2>
      <p className="game-lead">
        詐欺師役からのメッセージに返信をえらぶだけ。あなたのだまされにくさを S〜D のランクで判定します。
      </p>

      <section className="game-challenge" aria-labelledby="game-challenge-title">
        <h3 id="game-challenge-title" className="game-challenge-title">
          おまかせで{CHALLENGE_LENGTH}本チャレンジ
        </h3>
        <p className="game-challenge-sub">約5分・文字入力なし・ログイン不要</p>
        {lastChallenge && (
          <p className="game-challenge-last">
            前回の総合ランク <span className="game-challenge-rank">{lastChallenge.rank}</span>
          </p>
        )}
        <a className="game-challenge-start" href={challengeHash(1)}>
          はじめる
        </a>
      </section>

      <h3 className="section-title">手口をえらんで1本だけ</h3>
      <ul className="game-list">
        {SCENARIOS.map((s) => {
          const played = saved[s.id];
          return (
            <li key={s.id}>
              <a className="game-row" href={gameHash(s.id)}>
                <span className="game-row-body">
                  <span className="game-row-title">{s.category}</span>
                  <span className="game-row-sub">
                    {channelLabelOf(s)}・{DIFFICULTY_LABELS[s.difficulty]}
                  </span>
                </span>
                {played ? (
                  <span className="game-badge game-badge-rank">
                    <span className="sr-only">前回のランク </span>
                    {played.rank}
                  </span>
                ) : (
                  <span className="game-badge">未プレイ</span>
                )}
                <Icon name="chevronRight" size={22} />
              </a>
            </li>
          );
        })}
        {COMING_SOON.map((name) => (
          <li key={name}>
            <div className="game-row game-row-disabled" aria-disabled="true">
              <span className="game-row-body">
                <span className="game-row-title">{name}</span>
              </span>
              <span className="game-badge">準備中</span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
