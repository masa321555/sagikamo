// 体験トップ: シナリオ一覧（プレイできるものを先に並べ、ほかは「準備中」として押せない行で表示）

import { useState } from "react";
import { CHANNEL_LABELS, COMING_SOON, DIFFICULTY_LABELS } from "../../../game/catalog.ts";
import { gameHash } from "../../../game/route.ts";
import { SCENARIOS } from "../../../game/scenarios/index.ts";
import { loadResults } from "../../../game/storage.ts";
import { Icon } from "../../components/icons.tsx";

export function GameTop() {
  const [saved] = useState(() => loadResults());

  return (
    <div className="game">
      <h2 className="game-title">詐欺を、安全に体験する。</h2>
      <p className="game-lead">
        詐欺師役からのメッセージに返信をえらぶだけ。あなたのだまされにくさを S〜D のランクで判定します。
      </p>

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
                    {CHANNEL_LABELS[s.channel]}・{DIFFICULTY_LABELS[s.difficulty]}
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
