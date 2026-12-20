// 体験機能のコンテナ: ルートに応じて画面を出し分け、プレイ中の状態をメモリ上で持つ。
// 遊び方は2つ: 手口をえらんで1本だけ（#/game/:id）と、おまかせで3本チャレンジ（#/game/challenge/:step）。
// 状態（選んだ選択肢IDの配列）はどこにも保存しない。保存するのは終了時の成績だけ（storage.ts）。

import { useEffect, useMemo, useRef, useState } from "react";
import { CHALLENGE_LENGTH, challengeHash, gameHash, parseGameRoute } from "../../../game/route.ts";
import { CHALLENGE_SCENARIO_IDS, getScenario } from "../../../game/scenarios/index.ts";
import { scoreGame, scoreScenario, toRank } from "../../../game/scoring.ts";
import { saveChallenge, saveResult } from "../../../game/storage.ts";
import { postGameResult } from "../../../game/report.ts";
import type { PlayLog, Scenario, ScenarioResult } from "../../../game/types.ts";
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

/** 3本チャレンジの途中経過: 終えたシナリオのプレイ記録（出題順）。メモリ上だけに持ち、中断したら捨てる */
interface Challenge {
  finished: PlayLog[];
}

function toLog(scenario: Scenario, choiceIds: string[]): PlayLog {
  return { scenarioId: scenario.id, scenarioVersion: scenario.version, choiceIds };
}

/** シナリオを1本終えたときの端末内保存（1本プレイ・3本チャレンジ共通。体験トップの各行のランクになる） */
function saveScenarioResult(scenario: Scenario, r: ScenarioResult): void {
  saveResult(scenario.id, {
    rank: toRank(r.normalized),
    normalized: r.normalized,
    outcome: r.outcome,
    playedAt: new Date().toISOString(),
  });
}

export default function GameApp({ hash }: { hash: string }) {
  const route = parseGameRoute(hash) ?? { view: "top" as const, scenarioId: null, challenge: null };
  const step = typeof route.challenge === "number" ? route.challenge : null;
  const scenario = step !== null
    ? getScenario(CHALLENGE_SCENARIO_IDS[step - 1] ?? "")
    : route.scenarioId ? getScenario(route.scenarioId) : null;
  const [session, setSession] = useState<Session | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  // 匿名集計と総合成績の保存を、1回のプレイにつき1回だけにするための目印
  const reported = useRef<Session | null>(null);
  const challengeSaved = useRef<Challenge | null>(null);

  const active = session && scenario && session.scenarioId === scenario.id ? session : null;
  const finishedCount = challenge?.finished.length ?? 0;

  // 状態なしで途中の画面に来た場合の戻し先を決める
  let redirect: string | null = null;
  if (route.challenge === "result") {
    // 総合成績: 3本とも終えていなければ体験トップへ
    if (finishedCount !== CHALLENGE_LENGTH) redirect = gameHash();
  } else if (step !== null) {
    // 3本チャレンジ: 途中経過がなければ、どの画面でも体験トップへ戻す（再開はできない）
    if (!scenario) redirect = gameHash();
    else if (route.view === "intro") {
      if (step > 1 && finishedCount !== step - 1) redirect = gameHash();
    } else if (route.view === "play") {
      if (active?.done && finishedCount === step) redirect = challengeHash(step, "ending");
      else if (!active || finishedCount !== step - 1) redirect = gameHash();
    } else if (!active?.done || finishedCount !== step) {
      redirect = gameHash();
    }
  } else if (route.view !== "top" && !scenario) {
    // 知らないシナリオは体験トップへ
    redirect = gameHash();
  } else if (scenario && route.view === "play" && !active) {
    // 1本プレイ: 状態なしで play 以降に来た場合は導入へ
    redirect = gameHash(scenario.id);
  } else if (scenario && route.view === "play" && active?.done) {
    redirect = gameHash(scenario.id, "ending");
  } else if (scenario && (route.view === "ending" || route.view === "review" || route.view === "result") && !active?.done) {
    redirect = gameHash(scenario.id);
  }
  useEffect(() => {
    if (redirect) location.replace(redirect);
  }, [redirect]);

  // 体験トップへ戻ったら途中経過を捨てる（中断・戻る操作のどちらでも同じ。3本チャレンジも再開できない）
  useEffect(() => {
    if (route.view === "top") {
      setSession(null);
      setChallenge(null);
    }
  }, [route.view]);

  const log: PlayLog | null = useMemo(
    () => (active && scenario ? toLog(scenario, active.choiceIds) : null),
    [active, scenario],
  );
  const result = useMemo(
    () => (active?.done && scenario && log ? scoreScenario(scenario, log) : null),
    [active, scenario, log],
  );
  // 3本チャレンジの総合成績に並べる、シナリオごとの結果（出題順）
  const challengeEntries = useMemo(() => {
    if (!challenge) return [];
    return challenge.finished.flatMap((l) => {
      const s = getScenario(l.scenarioId);
      return s ? [{ scenario: s, result: scoreScenario(s, l) }] : [];
    });
  }, [challenge]);

  if (redirect) return null;

  // ---- 3本チャレンジの総合成績 ----
  if (route.challenge === "result") {
    if (!challenge || challengeEntries.length !== CHALLENGE_LENGTH) return null;
    return (
      <GameResultPage
        entries={challengeEntries}
        challenge
        onShown={() => {
          // 総合成績は端末内にだけ保存する（サーバーへは送らない）
          if (challengeSaved.current === challenge) return;
          challengeSaved.current = challenge;
          const total = scoreGame(challengeEntries.map((e) => e.result));
          saveChallenge({ rank: total.rank, score: total.score, playedAt: new Date().toISOString() });
        }}
      />
    );
  }

  if (route.view === "top" || !scenario) return <GameTop />;

  const progress = step !== null ? { step, total: CHALLENGE_LENGTH } : undefined;
  const hashFor = (sub: "play" | "ending" | "review") =>
    step !== null ? challengeHash(step, sub) : gameHash(scenario.id, sub);

  if (route.view === "intro") {
    return (
      <GameIntro
        scenario={scenario}
        progress={progress}
        onStart={() => {
          // 1本目を始めるとき（と、1本プレイを始めるとき）は、3本チャレンジの途中経過を新しくする
          if (step === 1) setChallenge({ finished: [] });
          else if (step === null) setChallenge(null);
          setSession({ scenarioId: scenario.id, choiceIds: [], done: false });
          // 履歴を置き換えて進む（チャット中に戻る操作をすると体験トップへ戻る）
          location.replace(hashFor("play"));
        }}
      />
    );
  }

  if (route.view === "play" && active) {
    return (
      <GameChat
        scenario={scenario}
        choiceIds={active.choiceIds}
        progress={progress}
        onChoose={(choiceId) => setSession({ ...active, choiceIds: [...active.choiceIds, choiceId] })}
        onEnd={() => {
          const finished = { ...active, done: true };
          const finishedLog = toLog(scenario, finished.choiceIds);
          const r = scoreScenario(scenario, finishedLog);
          saveScenarioResult(scenario, r);
          if (step !== null && challenge) {
            // 3本チャレンジではシナリオごとの成績画面を出さないので、匿名集計は1本終えた時点で送る（1本につき1回）
            if (reported.current !== active) {
              reported.current = active;
              postGameResult(scenario, finishedLog, r);
            }
            setChallenge({ finished: [...challenge.finished, finishedLog] });
          }
          setSession(finished);
          location.replace(hashFor("ending"));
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
        progress={progress}
        onNext={() => location.replace(hashFor("review"))}
      />
    );
  }
  if (route.view === "review") {
    const isLast = step === CHALLENGE_LENGTH;
    return (
      <GameReview
        scenario={scenario}
        choiceIds={active.choiceIds}
        progress={progress}
        nextLabel={step !== null && !isLast ? `次のシナリオへ（${step + 1} / ${CHALLENGE_LENGTH}）` : "成績を見る"}
        onNext={() => {
          if (step === null) location.replace(gameHash(scenario.id, "result"));
          else location.replace(isLast ? challengeHash("result") : challengeHash(step + 1));
        }}
      />
    );
  }
  return (
    <GameResultPage
      entries={[{ scenario, result }]}
      onShown={() => {
        // 匿名集計の送信は1プレイにつき1回
        if (reported.current === active) return;
        reported.current = active;
        postGameResult(scenario, log, result);
      }}
    />
  );
}
