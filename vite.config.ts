import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { devApiPlugin } from "./src/server/dev_api.ts";
import { gamePublicPlugin } from "./src/server/game_public.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const gameEnabled = env.VITE_FEATURE_GAME === "1";
  return {
    // gamePublicPlugin: 体験機能の写真（src/game/public/）は、フラグが有効なときだけ配信・出力する
    plugins: [react(), devApiPlugin(), gamePublicPlugin(gameEnabled)],
    server: { port: 5173, host: true }, // host: true で同一LAN内の実機からアクセス可能にする
    // maplibre-glはimport.meta.url経由でWorkerを生成するため、事前バンドルするとWorkerチャンクが404になる
    optimizeDeps: { exclude: ["maplibre-gl"] },
    // 体験機能のフラグ（VITE_FEATURE_GAME=1 で有効。package.json の deploy / deploy:staging / dev:game が付ける）。
    // 未設定のときも文字列定数に置き換え、さらに体験機能の入口を空の部品に差し替えて、
    // 無効なビルドの成果物に体験機能のコードが入らないようにする
    define: { "import.meta.env.VITE_FEATURE_GAME": JSON.stringify(gameEnabled ? "1" : "") },
    resolve: {
      alias: gameEnabled
        ? []
        : [
            {
              find: /^\.\/pages\/game\/GameApp\.tsx$/,
              replacement: fileURLToPath(new URL("./src/ui/pages/game/GameAppDisabled.tsx", import.meta.url)),
            },
            {
              // 「サギカモとは」に出す体験機能の説明（About.tsx から読み込む）
              find: /^\.\/game\/GameAbout\.tsx$/,
              replacement: fileURLToPath(new URL("./src/ui/pages/game/GameAboutDisabled.tsx", import.meta.url)),
            },
          ],
    },
  };
});
