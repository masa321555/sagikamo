// 体験機能のコンテナ: ルートに応じて画面を出し分け、プレイ中の状態をメモリ上で持つ。
// 遊び方は2つ: 手口をえらんで1本だけ（#/game/:id）と、おまかせで3本チャレンジ（#/game/challenge/:step）。
// 台本に partners があるシナリオは、導入とチャットのあいだに相手えらびとマッチングをはさむ。
// 状態（選んだ選択肢IDの配列、えらんだ相手）はどこにも保存しない。保存するのは終了時の成績だけ（storage.ts）。

import { useEffect, useMemo, useRef, useState } from "react";
import { fillScenario, findPartner } from "../../../game/play.ts";
import { CHALLENGE_LENGTH, challengeHash, gameHash, parseGameRoute } from "../../../game/route.ts";
import { CHALLENGE_SCENARIO_IDS, getScenario } from "../../../game/scenarios/index.ts";
import { scoreGame, scoreScenario, toRank } from "../../../game/scoring.ts";
import { saveChallenge, saveResult } from "../../../game/storage.ts";
import { postGameResult } from "../../../game/report.ts";
import type { PlayLog, Scenario, ScenarioResult } from "../../../game/types.ts";
import { GameTop } from "./GameTop.tsx";
import { GameIntro } from "./GameIntro.tsx";
import { GameMatch, GamePartnerSelect } from "./GamePartners.tsx";
import { GameChat } from "./GameChat.tsx";
import { GameEnding } from "./GameEnding.tsx";
import { GameReview } from "./GameReview.tsx";
import { GameResultPage } from "./GameResult.tsx";
import "./game.css";

interface Session {
  scenarioId: string;
  /** えらんだ相手のID（相手をえらぶシナリオで、えらぶ前は null。ほかのシナリオは常に null） */
  partnerId: string | null;
  choiceIds: string[];
  done: boolean;
}

/** 3本チャレンジの途中経過: 終えたシナリオのプレイ記録（出題順）。メモリ上だけに持ち、中断したら捨てる */
interface Challenge {
  finished: PlayLog[];
}

type SubView = "partner" | "match" | "play" | "ending" | "review";

function toLog(scenario: Scenario, session: Session): PlayLog {
  const log: PlayLog = { scenarioId: scenario.id, scenarioVersion: scenario.version, choiceIds: session.choiceIds };
  if (session.partnerId) log.partnerId = session.partnerId;
  return log;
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
  // 相手をえらぶシナリオかどうかと、えらんだ相手
  const needsPartner = (scenario?.partners?.length ?? 0) > 0;
  const partner = scenario && active ? findPartner(scenario, active.partnerId) : null;
  // えらんだ相手の名前と一人称を差し込んだ台本。画面に出す文はすべてここから読む
  const played = useMemo(() => (scenario ? fillScenario(scenario, partner) : null), [scenario, partner]);

  const introHash = step !== null ? challengeHash(step) : scenario ? gameHash(scenario.id) : gameHash();
  const isPreEnd = route.view === "partner" || route.view === "match" || route.view === "play";

  // 状態なしで途中の画面に来た場合の戻し先を決める
  let redirect: string | null = null;
  if (route.challenge === "result") {
    // 総合成績: 3本とも終えていなければ体験トップへ
    if (finishedCount !== CHALLENGE_LENGTH) redirect = gameHash();
  } else if (route.view !== "top" && !scenario) {
    // 知らないシナリオは体験トップへ
    redirect = gameHash();
  } else if (scenario && step !== null) {
    // 3本チャレンジ: 途中経過がなければ、どの画面でも体験トップへ戻す（再開はできない）
    if (route.view === "intro") {
      if (step > 1 && finishedCount !== step - 1) redirect = gameHash();
    } else if (isPreEnd) {
      if (route.view === "play" && active?.done && finishedCount === step) redirect = challengeHash(step, "ending");
      else if (!active || active.done || finishedCount !== step - 1) redirect = gameHash();
    } else if (!active?.done || finishedCount !== step) {
      redirect = gameHash();
    }
  } else if (scenario && isPreEnd) {
    // 1本プレイ: 状態なしで導入より先に来た場合は導入へ
    if (route.view === "play" && active?.done) redirect = gameHash(scenario.id, "ending");
    else if (!active) redirect = introHash;
  } else if (scenario && route.view !== "top" && route.view !== "intro" && !active?.done) {
    redirect = introHash;
  }
  // 相手えらび・マッチングは、相手をえらぶシナリオだけの画面。相手がえらばれていないままチャット以降へは進めない
  if (!redirect && scenario && active) {
    if (route.view === "partner" && !needsPartner) redirect = introHash;
    else if (route.view === "match" && !partner) redirect = introHash;
    else if (needsPartner && !partner && (route.view === "play" || route.view === "ending" || route.view === "review" || route.view === "result")) {
      redirect = introHash;
    }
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
    () => (active && scenario ? toLog(scenario, active) : null),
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

  if (route.view === "top" || !scenario || !played) return <GameTop />;

  const progress = step !== null ? { step, total: CHALLENGE_LENGTH } : undefined;
  const hashFor = (sub: SubView) => (step !== null ? challengeHash(step, sub) : gameHash(scenario.id, sub));

  if (route.view === "intro") {
    return (
      <GameIntro
        scenario={scenario}
        progress={progress}
        onStart={() => {
          // 1本目を始めるとき（と、1本プレイを始めるとき）は、3本チャレンジの途中経過を新しくする
          if (step === 1) setChallenge({ finished: [] });
          else if (step === null) setChallenge(null);
          setSession({ scenarioId: scenario.id, partnerId: null, choiceIds: [], done: false });
          // 履歴を置き換えて進む（プレイ中に戻る操作をすると体験トップへ戻る）
          location.replace(hashFor(needsPartner ? "partner" : "play"));
        }}
      />
    );
  }

  if (!active) return null;

  if (route.view === "partner") {
    return (
      <GamePartnerSelect
        scenario={scenario}
        progress={progress}
        onSelect={(partnerId) => {
          // 相手をえらび直した場合に備えて、やり取りは最初からにする
          setSession({ ...active, partnerId, choiceIds: [] });
          location.replace(hashFor("match"));
        }}
      />
    );
  }
  if (route.view === "match") {
    if (!partner) return null;
    return <GameMatch partner={partner} progress={progress} onNext={() => location.replace(hashFor("play"))} />;
  }

  if (route.view === "play") {
    return (
      <GameChat
        scenario={played}
        partner={partner}
        choiceIds={active.choiceIds}
        progress={progress}
        onChoose={(choiceId) => setSession({ ...active, choiceIds: [...active.choiceIds, choiceId] })}
        onEnd={() => {
          const finished = { ...active, done: true };
          const finishedLog = toLog(scenario, finished);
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

  if (!log || !result) return null;

  if (route.view === "ending") {
    return (
      <GameEnding
        scenario={played}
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
        scenario={played}
        partner={partner}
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
