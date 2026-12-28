// 「サギカモとは」に出す、体験機能の説明。
// 機能フラグが有効なビルドでのみ読み込む（無効なビルドでは vite.config.ts の alias で GameAboutDisabled.tsx に差し替わり、
// 体験機能の文言が成果物に入らない）。手口名・本数・心理の名前は、台本と表示用の定義から引く。

import { Icon } from "../../components/icons.tsx";
import { PSYCH_LABELS } from "../../../game/catalog.ts";
import { CHALLENGE_LENGTH } from "../../../game/route.ts";
import { SCENARIOS } from "../../../game/scenarios/index.ts";
import { FICTION_NOTE } from "./GameIntro.tsx";

export default function GameAbout() {
  const categories = [...new Set(SCENARIOS.map((s) => s.category))];
  const psych = PSYCH_LABELS.map(([, label]) => label);

  return (
    <div className="card">
      <p className="icon-title" style={{ margin: 0, fontWeight: 800, color: "var(--navy)" }}><Icon name="chat" size={20} />体験</p>
      <p>
        詐欺師役から届くメッセージや電話に、あなたならどう返すかをえらんで進める練習です。
        文字入力もログインもいりません。時間制限はなく、いつでも中断できます。
        知っているつもりの手口でも、やり取りの中で気づけるかどうかを、安全に試せます。
      </p>
      <ul className="evidence-list">
        <li><strong>おまかせで{CHALLENGE_LENGTH}本チャレンジ</strong>: {CHALLENGE_LENGTH}つの手口を続けて体験し、最後に総合ランクが出ます（約5分）</li>
        <li><strong>手口をえらんで1本だけ</strong>: {categories.join("・")}からえらべます</li>
        <li><strong>ふりかえり</strong>: どこにあやしいサインがあったかを、場面ごとに確認できます</li>
        <li><strong>成績</strong>: だまされにくさを S〜D のランクでお伝えします。つかれやすい心理（{psych.join("・")}）の傾向もわかります</li>
      </ul>
      <p className="source-note">
        {FICTION_NOTE}
        成績はこの端末の中にだけ保存します。サーバーに記録するのは、えらばれた選択肢や結末の件数だけで、だれがえらんだかは記録しません。
      </p>
      <p style={{ marginBottom: 0 }}>
        <a className="button-secondary" href="#/game">体験してみる</a>
      </p>
    </div>
  );
}
