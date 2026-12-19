// 体験機能のコンテナ: ルートに応じて6画面を出し分け、プレイ中の状態をメモリ上で持つ。
// 状態（選んだ選択肢IDの配列）はどこにも保存しない。保存するのは終了時の成績だけ（storage.ts）。

import { useEffect, useMemo, useRef, useState } from "react";
import { gameHash, parseGameRoute } from "../../../game/route.ts";
import { getScenario } from "../../../game/scenarios/index.ts";
import { scoreScenario, toRank } from "../../../game/scoring.ts";
import { saveResult } from "../../../game/storage.ts";
import { postGameResult } from "../../../game/report.ts";
import type { PlayLog } from "../../../game/types.ts";
import { GameTop } from "./GameTop.tsx";
import { GameIntro } from "./GameIntro.tsx";
import { GameChat } from "./GameChat.tsx";
import { GameEnding } from "./GameEnding.tsx";
import { GameReview } from "./GameReview.tsx";
import { GameResultPage } from "./GameResult.tsx";
import "./game.css";

interface Session {
  scenarioId: string;
  choiceIds: string[];
  done: boolean;
}

export default function GameApp({ hash }: { hash: string }) {
  const route = parseGameRoute(hash) ?? { view: "top" as const, scenarioId: null };
  const scenario = route.scenarioId ? getScenario(route.scenarioId) : null;
  const [session, setSession] = useState<Session | null>(null);
  const reported = useRef<Session | null>(null);

  const active = session && scenario && session.scenarioId === scenario.id ? session : null;

  // 状態なしで play 以降に来た場合は導入へ、知らないシナリオは体験トップへ戻す
  let redirect: string | null = null;
  if (route.view !== "top" && !scenario) redirect = gameHash();
  else if (scenario && route.view === "play" && !active) redirect = gameHash(scenario.id);
  else if (scenario && route.view === "play" && active?.done) redirect = gameHash(scenario.id, "ending");
  else if (scenario && (route.view === "ending" || route.view === "review" || route.view === "result") && !active?.done) {
    redirect = gameHash(scenario.id);
  }
  useEffect(() => {
    if (redirect) location.replace(redirect);
  }, [redirect]);

  // 体験トップへ戻ったら途中経過を捨てる（中断・戻る操作のどちらでも同じ）
  useEffect(() => {
    if (route.view === "top") setSession(null);
  }, [route.view]);

  const log: PlayLog | null = useMemo(
    () => (active && scenario ? { scenarioId: scenario.id, scenarioVersion: scenario.version, choiceIds: active.choiceIds } : null),
    [active, scenario],
  );
  const result = useMemo(
    () => (active?.done && scenario && log ? scoreScenario(scenario, log) : null),
    [active, scenario, log],
  );

  if (redirect) return null;
  if (route.view === "top" || !scenario) return <GameTop />;

  if (route.view === "intro") {
    return (
      <GameIntro
        scenario={scenario}
        onStart={() => {
          setSession({ scenarioId: scenario.id, choiceIds: [], done: false });
          // 履歴を置き換えて進む（チャット中に戻る操作をすると体験トップへ戻る）
          location.replace(gameHash(scenario.id, "play"));
        }}
      />
    );
  }

  if (route.view === "play" && active) {
    return (
      <GameChat
        scenario={scenario}
        choiceIds={active.choiceIds}
        onChoose={(choiceId) => setSession({ ...active, choiceIds: [...active.choiceIds, choiceId] })}
        onEnd={() => {
          const finished = { ...active, done: true };
          const r = scoreScenario(scenario, {
            scenarioId: scenario.id,
            scenarioVersion: scenario.version,
            choiceIds: finished.choiceIds,
          });
          saveResult(scenario.id, {
            rank: toRank(r.normalized),
            normalized: r.normalized,
            outcome: r.outcome,
            playedAt: new Date().toISOString(),
          });
          setSession(finished);
          location.replace(gameHash(scenario.id, "ending"));
        }}
        onQuit={() => location.replace(gameHash())}
      />
    );
  }

  if (!active || !log || !result) return null;

  if (route.view === "ending") {
    return (
      <GameEnding
        scenario={scenario}
        choiceIds={active.choiceIds}
        result={result}
        onNext={() => location.replace(gameHash(scenario.id, "review"))}
      />
    );
  }
  if (route.view === "review") {
    return (
      <GameReview
        scenario={scenario}
        choiceIds={active.choiceIds}
        onNext={() => location.replace(gameHash(scenario.id, "result"))}
      />
    );
  }
  return (
    <GameResultPage
      scenario={scenario}
      result={result}
      onShown={() => {
        // 匿名集計の送信は1プレイにつき1回
        if (reported.current === active) return;
        reported.current = active;
        postGameResult(scenario, log, result);
      }}
    />
  );
}
