// 体験機能のルート解析（ハッシュ ⇔ 画面）。環境変数に依存しない純粋な関数だけを置き、単体テストから直接読めるようにする。
// アプリからは route.ts 経由で使う。

// partner（相手えらび）と match（マッチング）は、台本に partners があるシナリオだけで使う
export type GameView = "top" | "intro" | "partner" | "match" | "play" | "ending" | "review" | "result";

/** 3本チャレンジで続けて遊ぶ本数（出題順は scenarios/index.ts の CHALLENGE_SCENARIO_IDS） */
export const CHALLENGE_LENGTH = 3;

export interface GameRoute {
  view: GameView;
  /** 1本ずつのプレイで遊んでいるシナリオ。体験トップと3本チャレンジでは null */
  scenarioId: string | null;
  /** 3本チャレンジの何本目か（1始まり）。総合成績は "result"。3本チャレンジでなければ null */
  challenge: number | "result" | null;
}

const SUB_VIEWS: readonly GameView[] = ["partner", "match", "play", "ending", "review", "result"];
const CHALLENGE_SUB_VIEWS: readonly GameView[] = ["partner", "match", "play", "ending", "review"];

/** #/game/challenge/... の解釈。形が合わなければ null（呼び出し側で体験トップへ戻す） */
function parseChallengeRoute(parts: string[]): GameRoute | null {
  if (parts[2] === "result" && parts.length === 3) return { view: "result", scenarioId: null, challenge: "result" };
  const step = Number(parts[2]);
  if (!Number.isInteger(step) || step < 1 || step > CHALLENGE_LENGTH || parts[2] !== String(step)) return null;
  const sub = parts[3] as GameView | undefined;
  if (sub === undefined) return { view: "intro", scenarioId: null, challenge: step };
  return CHALLENGE_SUB_VIEWS.includes(sub) ? { view: sub, scenarioId: null, challenge: step } : null;
}

/** ハッシュ（#/game/...）を体験機能のルートに解釈する。体験機能のルートでなければ null */
export function parseGameRoute(hash: string): GameRoute | null {
  const parts = hash.replace(/^#\/?/, "").split("?")[0].split("/").filter(Boolean);
  if (parts[0] !== "game") return null;
  if (parts.length === 1) return { view: "top", scenarioId: null, challenge: null };
  if (parts[1] === "challenge") {
    // 形が合わないものは「知らないシナリオ」と同じ扱いにして、体験トップへ戻す
    return parseChallengeRoute(parts) ?? { view: "intro", scenarioId: "challenge", challenge: null };
  }
  const scenarioId = decodeURIComponent(parts[1]);
  const sub = parts[2] as GameView | undefined;
  if (sub && SUB_VIEWS.includes(sub)) return { view: sub, scenarioId, challenge: null };
  return { view: "intro", scenarioId, challenge: null };
}

/** プレイ中の画面（導入・相手えらび・マッチング・チャット・結末・ふりかえり）はヘッダーとフッターを出さない */
export function isBareGameView(view: GameView): boolean {
  return view !== "top" && view !== "result";
}

export function gameHash(scenarioId?: string, sub?: Exclude<GameView, "top" | "intro">): string {
  if (!scenarioId) return "#/game";
  return sub ? `#/game/${encodeURIComponent(scenarioId)}/${sub}` : `#/game/${encodeURIComponent(scenarioId)}`;
}

/** 3本チャレンジのハッシュ。step は何本目か（1始まり）、"result" は総合成績 */
export function challengeHash(step: number | "result", sub?: "partner" | "match" | "play" | "ending" | "review"): string {
  if (step === "result") return "#/game/challenge/result";
  return sub ? `#/game/challenge/${step}/${sub}` : `#/game/challenge/${step}`;
}
