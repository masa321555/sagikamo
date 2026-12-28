// サギカモとは（初回利用者向けの説明ページ）
// トーンは「隣にいる冷静な家族」。断定表現を使わず、見立てであることを明示する（CLAUDE.mdルール1・6章）
// キャラクターは判定・結果画面と同じポーズを使い分け、白背景カード上にのみ配置する
// 機能の並びは下部ナビと同じ順（判定 → マップ → 体験 → 図鑑 → 相談）にする

import { Suspense, lazy } from "react";
import { getTechniques } from "../api.ts";
import { Kamo } from "../components/common.tsx";
import { Icon } from "../components/icons.tsx";
import { GAME_ENABLED } from "../../game/route.ts";

// 体験機能の説明（機能フラグが有効なビルドでのみ読み込む。無効なビルドでは vite.config.ts の alias で空の部品になる）
const GameAbout = GAME_ENABLED ? lazy(() => import("./game/GameAbout.tsx")) : null;

// 図鑑の説明で例に出す手口。名前は data/config/techniques.json から引く（ここに手口名を書かない: ルール7）
const ZUKAN_EXAMPLE_IDS = ["nise_keisatsu", "kanpukin", "sns_toushi_romance"];

const cardTitle = { margin: 0, fontWeight: 800, color: "var(--navy)" } as const;

export function About() {
  const techniques = getTechniques().techniques;
  const zukanExamples = ZUKAN_EXAMPLE_IDS
    .map((id) => techniques.find((t) => t.id === id)?.name)
    .filter((name): name is string => !!name);

  return (
    <div>
      <h2 className="section-title" style={{ marginTop: 0, fontSize: "1.25rem" }}>サギカモとは</h2>
      <div className="card" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <p style={{ margin: 0, flex: 1 }}>
          サギカモは、「これって詐欺かも?」と感じたときに使う、無料の詐欺被害防止サービスです。
          不審な電話・メール・SMS・SNS・ハガキの内容をAIが見立て、東京都の実データ（警視庁の統計）とあわせて、
          次にすべき行動までご案内します。
        </p>
        <Kamo pose="base" size={96} alt="サギカモのキャラクター" />
      </div>

      <div className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}>こんなときに使ってください</h3>
        <ul className="evidence-list">
          <li>身に覚えのない料金請求のSMS・メール・ハガキが届いたとき</li>
          <li>役所・警察・銀行を名乗る電話やメッセージが来たとき</li>
          <li>知らない番号や、「+」から始まる番号から電話がかかってきたとき</li>
          <li>SNSやマッチングアプリで投資やお金の話が出たとき</li>
          <li>SNSで「高額報酬」「即日即金」といった仕事の誘いを見かけたとき</li>
          <li>パソコンやスマホに突然「ウイルス感染」の警告が出たとき</li>
          <li>ご家族に届いた不審なメッセージが心配なとき</li>
        </ul>
        <p style={{ marginBottom: 0 }}>
          迷ったら、まず試してみてください。判定は無料で、ログインもいりません。貼り付けた内容が保存されることはありません。
        </p>
      </div>

      <h3 className="section-title">おもな機能</h3>

      <div className="card">
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <div style={{ flex: 1 }}>
            <p className="icon-title" style={cardTitle}><Icon name="search" size={20} />判定</p>
            <p>
              AIが「どの手口に近いか」「危険度はどれくらいか」を根拠つきで見立てて、
              あなたの街での認知件数と、次にすべき行動までお伝えします。
              伝え方は4とおり。使いやすい方法をお選びください。
            </p>
          </div>
          <Kamo pose="inspect" size={80} alt="虫眼鏡で文面を調べるサギカモ" />
        </div>
        <ul className="evidence-list" style={{ marginBottom: 0 }}>
          <li>
            <strong>電話チェック</strong>: かかってきた番号の確認（国際電話番号など）と、ボタンをえらぶだけの3つの質問で判定。
            文字入力はいりません。番号だけ確認して終えることもできます
          </li>
          <li><strong>カメラ・写真</strong>: 届いたハガキや、べつの携帯の画面を撮って判定。スクリーンショットもOK</li>
          <li><strong>貼り付け</strong>: メール・SMS・LINEなどの文面をコピーして貼るだけ</li>
          <li><strong>声で伝える</strong>: 電話で言われた内容を、話すだけで入力</li>
        </ul>
        <p style={{ marginBottom: 0 }}>
          判定結果は音声での読み上げにも対応しています。
          電話番号は偽装できるため、番号の確認だけで安心せず、内容もあわせてチェックするのがおすすめです。
        </p>
      </div>

      <div className="card">
        <p className="icon-title" style={cardTitle}><Icon name="map" size={20} />マップ</p>
        <p style={{ marginBottom: 0 }}>
          東京都の62区市町村ごとに、詐欺の認知件数をもとにしたリスク指数を色分けした地図で見られます。
          指数は「全年代」と「高齢者」、「当年」と「前年」で切り替えられ、地域は一覧からもえらべます。
          地域を選ぶと、その中で件数が多い町丁トップ5と、サギカモに寄せられた今月の相談の傾向もわかります
          （相談の件数が少ない地域では表示しません）。
          「自宅」と「実家」を登録しておくと、離れて暮らすご家族の地域の状況もすぐ確認できます。
        </p>
      </div>

      {GameAbout && <Suspense fallback={null}><GameAbout /></Suspense>}

      <div className="card">
        <p className="icon-title" style={cardTitle}><Icon name="book" size={20} />図鑑</p>
        <p style={{ marginBottom: 0 }}>
          {zukanExamples.join("・")}など、代表的な{techniques.length}つの手口を紹介しています。
          よくあるフレーズと「最初にすること」を知っておくだけでも、いざというときの備えになります。
        </p>
      </div>

      <div className="card">
        <p className="icon-title" style={cardTitle}><Icon name="phone" size={20} />相談</p>
        <p style={{ marginBottom: 0 }}>
          「110（緊急）」「#9110（警察相談）」「188（消費者ホットライン）」の使い分けと、
          お住まいの区市町村の高齢者相談窓口をご案内します。ひとりで抱え込まず、早めの相談が一番の対策です。
          電話に出てしまった・情報を伝えてしまったときは「対処ナビ」で、いまの状況をえらぶと、次にすることを順番に確認できます。
          着信のブロックは、警視庁のアプリ「デジポリス」などの設定方法をご案内します。
        </p>
      </div>

      <div className="card" style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <div style={{ flex: 1 }}>
          <p className="icon-title" style={cardTitle}><Icon name="mail" size={20} />まもるカード</p>
          <p style={{ marginBottom: 0 }}>
            判定結果や手口図鑑から、注意してほしいポイントをやさしい言葉と大きな文字でまとめた
            1枚の画像を作れます。LINEなどで送るだけで、離れて暮らすご家族に
            「こんな連絡に気をつけて」を伝えられます。あなたの判定が、家族の備えになります。
          </p>
        </div>
        <Kamo pose="card" size={80} alt="カードを差し出すサギカモ" />
      </div>

      <div className="card">
        <h3 className="section-title" style={{ marginTop: 0 }}>安心して使っていただくために</h3>
        <ul className="evidence-list" style={{ marginBottom: 0 }}>
          <li>判定はAIによる「見立て」であり、詐欺かどうかを断定するものではありません。危険度が低いと出ても、新しい手口の可能性は残ります。お金の話が出たら、一度切って相談を。</li>
          <li>貼り付けた文面・画像は、その場で判定してすぐに破棄します。サーバーには保存しません。文面にあるURLを開くこともありません。</li>
          <li>電話チェックで入力した番号は、この端末の中だけで確認します。保存も送信もしません。</li>
          <li>記録するのは、判定結果の分類（月・地域・手口の型・危険度・どの入口から使ったか）と、電話チェックの分類（番号の種類と、えらんだ相手の種類）の件数だけです。文面や電話番号そのものは記録しません。</li>
          <li>現在地を自動で取得することはありません。地域は、ご自身でえらんだものだけを使います。</li>
          <li>地図や件数は、すべて警視庁・東京都の公開データに基づいており、画面に出典を表示しています。</li>
        </ul>
      </div>

      <p style={{ marginTop: 16 }}>
        <a className="button-secondary" href="#/">さっそく判定してみる</a>
      </p>
    </div>
  );
}
