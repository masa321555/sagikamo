// 成績: ランク・点数・弱点タイプ・5つの心理の回数。採点は scoring.ts（クライアント側で完結）
// 1本プレイの成績と、3本チャレンジの総合成績（シナリオ別が3行になる）の両方に使う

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

export interface ResultEntry {
  scenario: Scenario;
  result: ScenarioResult;
}

export function GameResultPage({
  entries,
  challenge = false,
  onShown,
}: {
  /** 採点したシナリオ（1本プレイは1件、3本チャレンジは出題順に3件） */
  entries: ResultEntry[];
  /** 3本チャレンジの総合成績として表示する */
  challenge?: boolean;
  onShown: () => void;
}) {
  const onShownRef = useRef(onShown);
  onShownRef.current = onShown;
  useEffect(() => {
    onShownRef.current();
  }, []);

  const game = scoreGame(entries.map((e) => e.result));
  // 心理別の回数は、全シナリオの合計
  const counts = PSYCH_LABELS.map(([tag, label]) => ({
    tag,
    label,
    n: entries.reduce((sum, e) => sum + (e.result.tagCounts[tag] ?? 0), 0),
  }));
  const barMax = Math.max(3, ...counts.map((c) => c.n));
  // 人物の写真が出るシナリオ（相手をえらぶシナリオ）を含む成績には、写真についての注記を出す
  const hasPartnerPhotos = entries.some((e) => (e.scenario.partners?.length ?? 0) > 0);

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
          今回の{challenge ? `${entries.length}つの` : ""}手口での結果です。手口は毎月変わるので、初めて見る手口は、サギカモで判定してください。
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
      {entries.map(({ scenario, result }) => (
        <div key={scenario.id} className="game-row game-row-static">
          <span className="game-row-body">
            <span className="game-row-title">{scenario.category}</span>
          </span>
          <span className={`game-tag ${OUTCOME_TAG[result.outcome]}`}>{OUTCOME_DISPLAY[result.outcome].short}</span>
          <span className="game-row-rank">
            <span className="sr-only">ランク </span>
            {toRank(result.normalized)}
          </span>
        </div>
      ))}

      <button type="button" className="judge-button game-soon-button" disabled>
        結果をシェアする（準備中）
      </button>
      <button type="button" className="judge-button game-soon-button" disabled>
        家族にも挑戦してもらう（準備中）
      </button>

      {challenge ? (
        <a className="button-secondary game-wide-link" href={gameHash()}>
          べつの手口もためす
        </a>
      ) : (
        <a className="button-secondary game-wide-link" href={gameHash(entries[0].scenario.id)}>
          もう一度プレイ
        </a>
      )}
      <p className="game-judge-link">
        <a href="#/">あやしいメッセージを判定する</a>
      </p>
      {hasPartnerPhotos && (
        <p className="game-photo-note">このシナリオに登場する人物の写真は、AIで作った架空のものです。</p>
      )}
    </div>
  );
}
