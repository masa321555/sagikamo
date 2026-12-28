// 体験機能の機能フラグとルート解析（アプリ本体から静的に読み込む軽量モジュール）
// フラグはビルド時の環境変数 VITE_FEATURE_GAME=1 で有効になる（本番・テスト環境のデプロイと dev:game で有効。未設定なら無効）

export const GAME_ENABLED: boolean = import.meta.env.VITE_FEATURE_GAME === "1";

export * from "./routeParse.ts";
