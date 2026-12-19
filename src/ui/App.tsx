// アプリシェル: ハッシュルーティング＋ヘッダー＋フッター（相談導線常設）＋下部ナビ

import { Suspense, lazy, useEffect, useState } from "react";
import { Home } from "./pages/Home.tsx";
import { Result } from "./pages/Result.tsx";
import { MapPage } from "./pages/MapPage.tsx";
import { Zukan } from "./pages/Zukan.tsx";
import { Consult } from "./pages/Consult.tsx";
import { About } from "./pages/About.tsx";
import { PhoneCheck } from "./pages/PhoneCheck.tsx";
import { AfterCall } from "./pages/AfterCall.tsx";
import { isForcedDemo } from "./api.ts";
import { Icon } from "./components/icons.tsx";
import { GAME_ENABLED, isBareGameView, parseGameRoute } from "../game/route.ts";
import type { JudgeResponse } from "./types.ts";

// 体験機能（機能フラグが有効なビルドでのみ読み込む。無効なら /game 以下のルートは存在しない扱い）
const GameApp = GAME_ENABLED ? lazy(() => import("./pages/game/GameApp.tsx")) : null;

type Route = "home" | "result" | "map" | "zukan" | "consult" | "about" | "phone" | "after" | "game";

function parseRoute(): Route {
  const h = location.hash.replace(/^#\/?/, "");
  if (GAME_ENABLED && parseGameRoute(location.hash)) return "game";
  if (h.startsWith("result")) return "result";
  if (h.startsWith("map")) return "map";
  if (h.startsWith("zukan")) return "zukan";
  if (h.startsWith("consult")) return "consult";
  if (h.startsWith("about")) return "about";
  if (h.startsWith("phone")) return "phone";
  if (h.startsWith("after")) return "after";
  return "home";
}

export function navigate(route: Route): void {
  location.hash = route === "home" ? "/" : `/${route}`;
}

export function App() {
  const [route, setRoute] = useState<Route>(parseRoute());
  // 体験機能は #/game/... の下位ルートで画面が変わるため、ハッシュそのものも持つ
  const [hash, setHash] = useState(location.hash);
  // 判定結果はメモリ内のみに保持（保存しない: CLAUDE.mdルール2）
  const [judgeResult, setJudgeResult] = useState<{ result: JudgeResponse; isDemo: boolean } | null>(null);

  useEffect(() => {
    const onHash = () => {
      setRoute(parseRoute());
      setHash(location.hash);
      // ページ遷移時は必ず最上部から表示する（判定結果の危険度バナーが最初に見えるように）
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // ハッシュ変更を伴わない画面切替（判定直後など）でも最上部へ
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route, judgeResult]);

  const page = (() => {
    switch (route) {
      case "result":
        return judgeResult ? (
          <Result result={judgeResult.result} isDemoJudgement={judgeResult.isDemo} />
        ) : (
          <Home onJudged={(r, d) => { setJudgeResult({ result: r, isDemo: d }); navigate("result"); }} />
        );
      case "map": return <MapPage />;
      case "zukan": return <Zukan />;
      case "consult": return <Consult />;
      case "about": return <About />;
      case "after": return <AfterCall />;
      case "game":
        return GameApp ? <Suspense fallback={null}><GameApp hash={hash} /></Suspense> : null;
      case "phone":
        return <PhoneCheck onJudged={(r, d) => { setJudgeResult({ result: r, isDemo: d }); navigate("result"); }} />;
      default:
        return <Home onJudged={(r, d) => { setJudgeResult({ result: r, isDemo: d }); navigate("result"); }} />;
    }
  })();

  // 体験のプレイ中（導入・チャット・結末・ふりかえり）は、ヘッダー・相談窓口の帯・下部ナビを出さない
  // （<main> の位置は変えない。位置が変わると体験機能のプレイ状態が作り直されてしまう）
  const gameRoute = route === "game" ? parseGameRoute(hash) : null;
  const bare = gameRoute !== null && isBareGameView(gameRoute.view);

  return (
    <div className="app">
      {!bare && (
        <header className="app-header">
          <h1>サギカモ</h1>
          {isForcedDemo() && <span className="demo-badge">サンプルデータ</span>}
          <a className="about-button" href="#/about">サギカモとは？</a>
        </header>
      )}
      <main className={bare ? "main-bare" : undefined}>{page}</main>
      {!bare && (
        <div className="consult-strip" aria-label="相談窓口">
          <a href="tel:110">110 緊急</a>
          <a href="tel:%239110">#9110 警察相談</a>
          <a href="tel:188">188 消費者</a>
        </div>
      )}
      {!bare && <nav className={GAME_ENABLED ? "bottom-nav bottom-nav-5" : "bottom-nav"} aria-label="メインナビゲーション">
        <a href="#/" className={route === "home" || route === "result" ? "active" : ""}>
          <span className="nav-icon" aria-hidden="true"><Icon name="search" size={22} /></span>判定
        </a>
        <a href="#/map" className={route === "map" ? "active" : ""}>
          <span className="nav-icon" aria-hidden="true"><Icon name="map" size={22} /></span>マップ
        </a>
        {GAME_ENABLED && (
          <a href="#/game" className={route === "game" ? "active" : ""}>
            <span className="nav-icon" aria-hidden="true"><Icon name="chat" size={22} /></span>体験
          </a>
        )}
        <a href="#/zukan" className={route === "zukan" ? "active" : ""}>
          <span className="nav-icon" aria-hidden="true"><Icon name="book" size={22} /></span>図鑑
        </a>
        <a href="#/consult" className={route === "consult" || route === "after" ? "active" : ""}>
          <span className="nav-icon" aria-hidden="true"><Icon name="phone" size={22} /></span>相談
        </a>
      </nav>}
    </div>
  );
}
