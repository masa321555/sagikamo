// チャット: 相手の吹き出しを0.8秒間隔で出し、出終わってから選択肢を表示する。
// 点数や正誤はプレイ中に一切表示しない。選択肢の並びはJSONの順のまま。

import { useEffect, useMemo, useRef, useState } from "react";
import { currentSpeaker, walkScenario } from "../../../game/play.ts";
import type { Scenario } from "../../../game/types.ts";
import { Icon } from "../../components/icons.tsx";
import { GameProgress, type Progress } from "./GameProgress.tsx";

const STEP_MS = 800;

function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function GameChat({
  scenario,
  choiceIds,
  progress,
  onChoose,
  onEnd,
  onQuit,
}: {
  scenario: Scenario;
  choiceIds: string[];
  /** 3本チャレンジ中だけ渡す（ヘッダー右端に「1 / 3」を出す） */
  progress?: Progress;
  onChoose: (choiceId: string) => void;
  onEnd: () => void;
  onQuit: () => void;
}) {
  const walk = useMemo(() => walkScenario(scenario, choiceIds), [scenario, choiceIds]);
  const [reduced] = useState(prefersReducedMotion);
  // 表示済みの吹き出しの数。動きを減らす設定の端末では間隔を置かず一括表示する
  const [revealed, setRevealed] = useState(() => (reduced ? walk.items.length : 1));
  const total = walk.items.length;
  const allShown = revealed >= total;
  const logRef = useRef<HTMLDivElement>(null);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;

  useEffect(() => {
    if (allShown) return;
    if (reduced) {
      setRevealed(total);
      return;
    }
    const t = setTimeout(() => setRevealed((r) => r + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [allShown, revealed, total, reduced]);

  // 結末に着いたら0.8秒おいて結末画面へ
  const ended = allShown && walk.end !== null;
  useEffect(() => {
    if (!ended) return;
    const t = setTimeout(() => onEndRef.current(), STEP_MS);
    return () => clearTimeout(t);
  }, [ended]);

  const showChoices = allShown && walk.pending !== null;

  // 第三者の発言は、同じ場面の2つ目以降の吹き出しに表示名が付かないので、読み上げ用に場面ごとの名前を引けるようにする
  const otherNames = useMemo(() => {
    const names: Record<string, string> = {};
    for (const item of walk.items) if (item.kind === "them" && item.name) names[item.nodeId] = item.name;
    return names;
  }, [walk]);

  // ヘッダーの相手。電話のシナリオでは、相手が話しはじめるまでは「着信中」だけを出し、
  // 転送などで話し手が代わったら、代わった相手に切り替える
  const isPhone = scenario.channel === "phone";
  const speaker = isPhone
    ? currentSpeaker(scenario, walk.items.slice(0, revealed))
    : { name: scenario.scammer.name, role: scenario.scammer.role };

  // 吹き出しが増えるたび（選択肢パネルの出入りも含む）に最下部までスクロール
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [revealed, showChoices]);

  return (
    <div className="game game-chat">
      {/* 進捗を出すときは肩書きが省略されないよう、折り返しを許す */}
      <header className={progress ? "game-header game-header-with-progress" : "game-header"}>
        <button type="button" className="game-header-action" onClick={onQuit}>
          中断
        </button>
        <span className="game-avatar" aria-hidden="true">
          {speaker ? speaker.name.slice(0, 1) : <Icon name="phone" size={20} />}
        </span>
        <span className="game-header-who">
          <span className="game-header-name">{speaker ? speaker.name : "着信中"}</span>
          {/* 電話のシナリオは、会話をチャット形式で見せていることが分かるよう「通話中」を添える */}
          {isPhone && speaker && <span className="game-header-call">通話中</span>}
          {speaker?.role && <span className="game-header-role">{speaker.role}</span>}
        </span>
        {progress && <GameProgress progress={progress} />}
      </header>
      <p className="game-practice-banner">
        <Icon name="shield" size={18} />
        練習モード：これは詐欺の再現です
      </p>

      <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-label="メッセージ">
        {walk.items.slice(0, revealed).map((item) => {
          if (item.kind === "system") {
            return (
              <p key={item.key} className="chat-system">
                {item.text}
              </p>
            );
          }
          if (item.kind === "me") {
            return (
              <div key={item.key} className="chat-row chat-row-me">
                <p className="chat-bubble chat-bubble-me">
                  <span className="sr-only">あなた：</span>
                  {item.text}
                </p>
              </div>
            );
          }
          return (
            <div key={item.key} className="chat-row">
              {item.name && <span className="chat-name">{item.name}</span>}
              <p className="chat-bubble">
                {!item.name && (
                  <span className="sr-only">
                    {item.from === "scammer" ? scenario.scammer.name : (otherNames[item.nodeId] ?? "")}：
                  </span>
                )}
                {item.text}
              </p>
            </div>
          );
        })}
      </div>

      {showChoices && walk.pending && (
        <div className="chat-choices">
          <p className="chat-choices-head">
            <span>{isPhone ? "どうするかをえらぶ" : "あなたの返信をえらぶ"}</span>
            <span className="chat-choices-count">{choiceIds.length + 1}回目の選択</span>
          </p>
          {walk.pending.choices.map((c) => (
            <button
              key={c.id}
              type="button"
              className="choice-button"
              onClick={() => {
                // 自分の返信はすぐに履歴へ出し、相手の返信はそこから0.8秒間隔で出す
                setRevealed(total + 1);
                onChoose(c.id);
              }}
            >
              {c.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
