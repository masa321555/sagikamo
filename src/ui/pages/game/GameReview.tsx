// ふりかえり: 今回のプレイで通過したポイントをカードで表示し、通らなかったものは折りたたみにまとめる

import { reviewTag, walkScenario, type ReviewTag } from "../../../game/play.ts";
import type { Partner, Scenario } from "../../../game/types.ts";
import { Kamo } from "../../components/common.tsx";
import { GameProgress, type Progress } from "./GameProgress.tsx";

const TAG_DISPLAY: Record<ReviewTag, { label: string; className: string }> = {
  fell: { label: "のってしまった", className: "game-tag-red" },
  waited: { label: "様子見した", className: "game-tag-amber" },
  spotted: { label: "見抜けた", className: "game-tag-green" },
};

export function GameReview({
  scenario,
  partner = null,
  choiceIds,
  progress,
  nextLabel = "成績を見る",
  onNext,
}: {
  /** 相手をえらぶシナリオでは、{name} {me} を置き換えた台本を渡す */
  scenario: Scenario;
  /** えらんだ相手（partners のないシナリオは null）。種明かしに写真を添える */
  partner?: Partner | null;
  choiceIds: string[];
  /** 3本チャレンジ中だけ渡す（ヘッダー右端に「1 / 3」を出す） */
  progress?: Progress;
  /** 下のボタンの文言（3本チャレンジの1・2本目は「次のシナリオへ」） */
  nextLabel?: string;
  onNext: () => void;
}) {
  const walk = walkScenario(scenario, choiceIds);
  const visited = new Set(walk.visitedMessageIds);
  const shown = scenario.review.points.filter((p) => visited.has(p.nodeId));
  const missed = scenario.review.points.filter((p) => !visited.has(p.nodeId));
  const reveal = scenario.review.reveal ?? [];

  return (
    <div className="game game-screen">
      <header className="game-header">
        <span className="game-header-title">ふりかえり</span>
        {progress && <GameProgress progress={progress} />}
      </header>
      <div className="game-body">
        <div className="card game-kamo-talk">
          <Kamo pose="inspect" size={72} alt="サギカモくん" />
          <p className="kamo-lead">
            あやしいサインは{shown.length}つあったよ。いっしょに見てみよう。
          </p>
        </div>

        {/* 種明かし: 見抜くポイントの前に、相手の正体をまとめて伝える */}
        {reveal.length > 0 && (
          <section className="card game-reveal" aria-labelledby="game-reveal-title">
            <div className="game-reveal-head">
              {partner && (
                <figure className="game-reveal-photo">
                  <img src={partner.profileImage} alt={`${partner.name}のプロフィール写真`} />
                  <figcaption>AIで作った写真</figcaption>
                </figure>
              )}
              <h3 id="game-reveal-title" className="game-reveal-title">
                種明かし
              </h3>
            </div>
            <ul className="game-reveal-list">
              {reveal.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
        )}

        {shown.map((p) => {
          const node = scenario.nodes[p.nodeId];
          const answer = walk.answerAfter[p.nodeId];
          const tag = answer ? TAG_DISPLAY[reviewTag(answer)] : null;
          return (
            <section key={p.nodeId} className="card game-review-card">
              <div className="game-review-head">
                <h3 className="game-review-title">{p.title}</h3>
                {tag && <span className={`game-tag ${tag.className}`}>{tag.label}</span>}
              </div>
              {node?.type === "message" && (
                <blockquote className="game-quote">
                  <span className="game-quote-text">{node.texts.join(" ")}</span>
                </blockquote>
              )}
              <p className="game-review-body">{p.body}</p>
            </section>
          );
        })}

        {missed.length > 0 && (
          <details className="game-missed">
            <summary>このあと出てくるはずだった手口（{missed.length}）</summary>
            {missed.map((p) => (
              <div key={p.nodeId} className="game-missed-item">
                <h3 className="game-review-title">{p.title}</h3>
                <p className="game-review-body">{p.body}</p>
              </div>
            ))}
          </details>
        )}

        <div className="first-action game-advice">{scenario.review.advice}</div>

        {/* 台本の元にした公開事例（ある場合だけ）。https のリンクだけを新しいタブで開く */}
        {scenario.reference?.url.startsWith("https://") && (
          <p className="game-reference">
            <a href={scenario.reference.url} target="_blank" rel="noopener noreferrer">
              参考：{scenario.reference.title}
              <span className="sr-only">（新しいタブで開きます）</span>
            </a>
          </p>
        )}
      </div>
      <div className="game-footer">
        <button type="button" className="judge-button" onClick={onNext}>
          {nextLabel}
        </button>
      </div>
    </div>
  );
}
