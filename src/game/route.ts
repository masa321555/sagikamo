// 体験機能の機能フラグとルート解析（アプリ本体から静的に読み込む軽量モジュール）
// フラグはビルド時の環境変数 VITE_FEATURE_GAME=1 で有効になる（テスト環境のみ。本番ビルドでは無効）

export const GAME_ENABLED: boolean = import.meta.env.VITE_FEATURE_GAME === "1";

export type GameView = "top" | "intro" | "play" | "ending" | "review" | "result";

export interface GameRoute {
  view: GameView;
  scenarioId: string | null;
}

const SUB_VIEWS: readonly GameView[] = ["play", "ending", "review", "result"];

/** ハッシュ（#/game/...）を体験機能のルートに解釈する。体験機能のルートでなければ null */
export function parseGameRoute(hash: string): GameRoute | null {
  const parts = hash.replace(/^#\/?/, "").split("?")[0].split("/").filter(Boolean);
  if (parts[0] !== "game") return null;
  if (parts.length === 1) return { view: "top", scenarioId: null };
  const scenarioId = decodeURIComponent(parts[1]);
  const sub = parts[2] as GameView | undefined;
  if (sub && SUB_VIEWS.includes(sub)) return { view: sub, scenarioId };
  return { view: "intro", scenarioId };
}

/** プレイ中の画面（導入・チャット・結末・ふりかえり）はヘッダーとフッターを出さない */
export function isBareGameView(view: GameView): boolean {
  return view === "intro" || view === "play" || view === "ending" || view === "review";
}

export function gameHash(scenarioId?: string, sub?: Exclude<GameView, "top" | "intro">): string {
  if (!scenarioId) return "#/game";
  return sub ? `#/game/${encodeURIComponent(scenarioId)}/${sub}` : `#/game/${encodeURIComponent(scenarioId)}`;
}
