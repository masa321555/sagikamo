// 体験機能だけで使う静的ファイル（登場人物の写真など）を配信するViteプラグイン。
// public/ に置くと機能フラグが無効のビルド（本番）にも入ってしまうため、src/game/public/ に置き、
// フラグが有効なとき（開発サーバーとテスト環境のビルド）だけ、同じパスで配信・出力する。
// 例: src/game/public/game/partners/aoi-profile.jpg → /game/partners/aoi-profile.jpg

import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

const ROOT = path.join(process.cwd(), "src/game/public");
const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** 配信してよい拡張子のファイルを、ROOT からの相対パス（/ 区切り）で列挙する */
function listFiles(dir = ROOT, prefix = ""): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return listFiles(path.join(dir, entry.name), rel);
    return path.extname(entry.name).toLowerCase() in TYPES ? [rel] : [];
  });
}

export function gamePublicPlugin(enabled: boolean): Plugin {
  return {
    name: "sagikamo-game-public",
    configureServer(server) {
      if (!enabled) return;
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0];
        if (req.method !== "GET" || !url.startsWith("/game/")) return next();
        // 列挙した一覧にあるファイルだけを返す（一覧にないパスは、ほかの処理に任せる）
        const rel = decodeURIComponent(url.slice(1));
        if (!listFiles().includes(rel)) return next();
        res.statusCode = 200;
        res.setHeader("Content-Type", TYPES[path.extname(rel).toLowerCase()]);
        res.end(fs.readFileSync(path.join(ROOT, rel)));
      });
    },
    generateBundle() {
      if (!enabled) return;
      for (const rel of listFiles()) {
        this.emitFile({ type: "asset", fileName: rel, source: fs.readFileSync(path.join(ROOT, rel)) });
      }
    },
  };
}
