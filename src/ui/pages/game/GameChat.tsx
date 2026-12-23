// チャット: 相手の吹き出しを0.8秒間隔で出し、出終わってから選択肢を表示する。
// 点数や正誤はプレイ中に一切表示しない。選択肢の並びはJSONの順のまま。
// 相手をえらぶシナリオでは、ヘッダーに相手の写真・名前・親密度メーターを出し、場面に応じて配色を切り替える。

import { useEffect, useMemo, useRef, useState } from "react";
import { currentSpeaker, imageSrc, sceneOf, walkScenario } from "../../../game/play.ts";
import type { Partner, Scenario } from "../../../game/types.ts";
import { Icon } from "../../components/icons.tsx";
import { GameProgress, type Progress } from "./GameProgress.tsx";

const STEP_MS = 800;

function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** 親密度メーター（採点には使わない演出。値はえらんだ選択肢の affinity の合計） */
function AffinityMeter({ value }: { value: number }) {
  return (
    <span className="game-affinity" role="img" aria-label={`親密度 ${value}パーセント`}>
      <span className="game-affinity-label" aria-hidden="true">
        <Icon name="heart" size={16} />
        親密度
      </span>
      <span className="game-affinity-row" aria-hidden="true">
        <span className="game-affinity-track">
          <span className="game-affinity-fill" style={{ width: `${value}%` }} />
        </span>
        <span className="game-affinity-value">{value}%</span>
      </span>
    </span>
  );
}

/**
 * 相手から届いた画像。枠の大きさは先に決めておき、読み込み中やファイルがない場合も同じ大きさの無地の枠を出す
 * （画像の有無で画面がずれたり崩れたりしないようにする）。
 */
function ChatImage({ src, alt, portrait }: { src: string | null; alt: string; portrait: boolean }) {
  const [failed, setFailed] = useState(src === null);
  return (
    <span
      className={portrait ? "chat-image chat-image-portrait" : "chat-image"}
      role={failed ? "img" : undefined}
      aria-label={failed ? alt : undefined}
    >
      {!failed && src && <img src={src} alt={alt} onError={() => setFailed(true)} />}
    </span>
  );
}

export function GameChat({
  scenario,
  partner = null,
  choiceIds,
  progress,
  onChoose,
  onEnd,
  onQuit,
}: {
  /** 相手をえらぶシナリオでは、{name} {me} を置き換えた台本を渡す */
  scenario: Scenario;
  /** えらんだ相手（partners のないシナリオは null） */
  partner?: Partner | null;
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
  const shown = walk.items.slice(0, revealed);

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
    ? currentSpeaker(scenario, shown)
    : { name: scenario.scammer.name, role: scenario.scammer.role };

  // 画面全体の見た目（アプリ風／メッセージアプリ風）。切り替えの場面のト書きを見せてから変える
  const scene = sceneOf(scenario, shown);

  // 吹き出しが増えるたび（選択肢パネルの出入りも含む）に最下部までスクロール
  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [revealed, showChoices]);

  const headerClass = partner
    ? "game-header game-header-partner"
    : progress
      ? "game-header game-header-with-progress" // 進捗を出すときは肩書きが省略されないよう、折り返しを許す
      : "game-header";

  return (
    <div className={`game game-chat game-scene-${scene}`}>
      <header className={headerClass}>
        <button type="button" className="game-header-action" onClick={onQuit}>
          中断
        </button>
        {partner ? (
          <>
            {/* 相手をえらぶシナリオ: 写真（飾り）と名前だけを出し、右側に親密度メーターを置く */}
            <span className="game-avatar game-avatar-photo" aria-hidden="true">
              <img src={partner.profileImage} alt="" />
            </span>
            <span className="game-header-who">
              <span className="game-header-name">{partner.name}</span>
            </span>
            <AffinityMeter value={walk.affinity} />
          </>
        ) : (
          <>
            <span className="game-avatar" aria-hidden="true">
              {speaker ? speaker.name.slice(0, 1) : <Icon name="phone" size={20} />}
            </span>
            <span className="game-header-who">
              <span className="game-header-name">{speaker ? speaker.name : "着信中"}</span>
              {/* 電話のシナリオは、会話をチャット形式で見せていることが分かるよう「通話中」を添える */}
              {isPhone && speaker && <span className="game-header-call">通話中</span>}
              {speaker?.role && <span className="game-header-role">{speaker.role}</span>}
            </span>
          </>
        )}
        {progress && <GameProgress progress={progress} />}
      </header>
      <p className="game-practice-banner">
        <Icon name="shield" size={18} />
        練習モード：これは詐欺の再現です
      </p>

      <div className="chat-log" ref={logRef} role="log" aria-live="polite" aria-label="メッセージ">
        {shown.map((item) => {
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
                <p className={item.scene === "app" ? "chat-bubble chat-bubble-me chat-bubble-me-app" : "chat-bubble chat-bubble-me"}>
                  <span className="sr-only">あなた：</span>
                  {item.text}
                </p>
              </div>
            );
          }
          if (item.kind === "image") {
            return (
              <div key={item.key} className="chat-row">
                <ChatImage
                  src={imageSrc(scenario, partner, item.imageKey)}
                  alt={`${scenario.scammer.name}から届いた写真`}
                  portrait={item.imageKey.startsWith("partner.")}
                />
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
            {walk.pending.prologue ? (
              // 雑談パートは採点しないので、回数は数えない
              <span>返信をえらぶ</span>
            ) : (
              <>
                <span>{isPhone ? "どうするかをえらぶ" : "あなたの返信をえらぶ"}</span>
                <span className="chat-choices-count">{walk.turns + 1}回目の選択</span>
              </>
            )}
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
