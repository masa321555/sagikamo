// 成績: ランク・点数・弱点タイプ・5つの心理の回数。採点は scoring.ts（クライアント側で完結）

import { useEffect, useRef } from "react";
import { OUTCOME_DISPLAY, PSYCH_LABELS } from "../../../game/catalog.ts";
import { gameHash } from "../../../game/route.ts";
import { RANK_LABELS, WEAKNESS_LABELS, scoreGame, toRank } from "../../../game/scoring.ts";
import type { Outcome, Scenario, ScenarioResult } from "../../../game/types.ts";

const OUTCOME_TAG: Record<Outcome, string> = {
  safe: "game-tag-green",
  narrow: "game-tag-amber",
  victim: "game-tag-red",
};

export function GameResultPage({
  scenario,
  result,
  onShown,
}: {
  scenario: Scenario;
  result: ScenarioResult;
  onShown: () => void;
}) {
  const onShownRef = useRef(onShown);
  onShownRef.current = onShown;
  useEffect(() => {
    onShownRef.current();
  }, []);

  const game = scoreGame([result]);
  const counts = PSYCH_LABELS.map(([tag, label]) => ({ tag, label, n: result.tagCounts[tag] ?? 0 }));
  const barMax = Math.max(3, ...counts.map((c) => c.n));

  return (
    <div className="game">
      <div className="game-rank-card">
        <div className="game-rank-head">
          <span className="game-rank-circle" aria-hidden="true">
            {game.rank}
          </span>
          <div>
            <p className="game-rank-pre">あなたのランクは {game.rank}</p>
            <p className="game-rank-name">{RANK_LABELS.playful[game.rank]}</p>
            <p className="game-rank-score">{game.score}点 / 100点</p>
          </div>
        </div>
        <p className="game-rank-note">
          今回の手口での結果です。手口は毎月変わるので、初めて見るメッセージはサギカモで判定してください。
        </p>
      </div>

      <div className="card">
        <p className="game-card-label">あなたの弱点タイプ</p>
        <p className="game-weakness">
          {game.weakness ? WEAKNESS_LABELS[game.weakness] : "今回は弱点が見つからなかったよ"}
        </p>
        <ul className="game-bars">
          {counts.map((c) => (
            <li key={c.tag} className="game-bar-row">
              <span className="game-bar-label">{c.label}</span>
              <span className="game-bar-track" aria-hidden="true">
                <span
                  className={`game-bar-fill${c.tag === game.weakness ? " game-bar-fill-top" : ""}`}
                  style={{ width: `${(c.n / barMax) * 100}%` }}
                />
              </span>
              <span className="game-bar-count">{c.n}回</span>
            </li>
          ))}
        </ul>
        <p className="source-note">数字は、その心理をつかれて相手にのってしまった回数です。</p>
      </div>

      <h3 className="section-title">シナリオ別</h3>
      <div className="game-row game-row-static">
        <span className="game-row-body">
          <span className="game-row-title">{scenario.category}</span>
        </span>
        <span className={`game-tag ${OUTCOME_TAG[result.outcome]}`}>{OUTCOME_DISPLAY[result.outcome].short}</span>
        <span className="game-row-rank">
          <span className="sr-only">ランク </span>
          {toRank(result.normalized)}
        </span>
      </div>

      <button type="button" className="judge-button game-soon-button" disabled>
        結果をシェアする（準備中）
      </button>
      <button type="button" className="judge-button game-soon-button" disabled>
        家族にも挑戦してもらう（準備中）
      </button>

      <a className="button-secondary game-wide-link" href={gameHash(scenario.id)}>
        もう一度プレイ
      </a>
      <p className="game-judge-link">
        <a href="#/">あやしいメッセージを判定する</a>
      </p>
    </div>
  );
}
