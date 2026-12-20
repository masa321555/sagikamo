// 結末: 結果に応じて見出しと色を変える（色だけに頼らず、ラベルとアイコンを必ず添える）

import { OUTCOME_DISPLAY } from "../../../game/catalog.ts";
import { walkScenario } from "../../../game/play.ts";
import type { Outcome, Scenario, ScenarioResult } from "../../../game/types.ts";
import { Icon, type IconName } from "../../components/icons.tsx";
import { GameProgress, type Progress } from "./GameProgress.tsx";

const OUTCOME_ICON: Record<Outcome, IconName> = { safe: "shieldCheck", narrow: "alertCircle", victim: "alert" };

export function GameEnding({
  scenario,
  choiceIds,
  result,
  progress,
  onNext,
}: {
  scenario: Scenario;
  choiceIds: string[];
  result: ScenarioResult;
  /** 3本チャレンジ中だけ渡す（ヘッダー右端に「1 / 3」を出し、ランクは最後にまとめて発表する旨を添える） */
  progress?: Progress;
  onNext: () => void;
}) {
  const end = walkScenario(scenario, choiceIds).end;
  const display = OUTCOME_DISPLAY[result.outcome];
  const fellCount = Object.values(result.tagCounts).reduce((a, n) => a + (n ?? 0), 0);

  return (
    <div className="game game-screen">
      <header className="game-header">
        <span className="game-header-title">{scenario.title}</span>
        {progress && <GameProgress progress={progress} />}
      </header>
      <div className="game-body">
        <div className={`game-outcome game-outcome-${result.outcome}`}>
          <Icon name={OUTCOME_ICON[result.outcome]} size={44} />
          <p className="game-outcome-label">{display.label}</p>
          <h2 className="game-outcome-headline">{display.headline}</h2>
        </div>

        <div className="card">
          <p className="game-card-label">そのあと</p>
          <p className="game-card-text">{end?.text}</p>
        </div>

        <div className="game-tiles">
          <div className="game-tile">
            <span className="game-tile-number">{result.turns}回</span>
            <span className="game-tile-label">えらんだ回数</span>
          </div>
          <div className="game-tile">
            <span className="game-tile-number">{fellCount}回</span>
            <span className="game-tile-label">相手にのった</span>
          </div>
        </div>
        {progress && (
          <p className="game-ending-note">ランクは{progress.total}本おわったあとにまとめて発表します。</p>
        )}
      </div>
      <div className="game-footer">
        <button type="button" className="judge-button" onClick={onNext}>
          見抜くポイントをふりかえる
        </button>
      </div>
    </div>
  );
}
