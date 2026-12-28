// 機能フラグが無効なビルドで GameAbout.tsx の代わりに読み込まれる空の部品（vite.config.ts の alias）。
// これにより、無効なビルドの成果物に体験機能の説明文が含まれない。

export default function GameAboutDisabled() {
  return null;
}
