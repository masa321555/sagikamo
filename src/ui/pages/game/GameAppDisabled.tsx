// 機能フラグが無効なビルドで GameApp.tsx の代わりに読み込まれる空の部品（vite.config.ts の alias）。
// これにより、無効なビルドの成果物に体験機能の台本・画面のコードが含まれない。

export default function GameAppDisabled(_props: { hash: string }) {
  return null;
}
