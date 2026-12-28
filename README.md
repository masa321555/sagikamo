# サギカモ

**「これって詐欺かも?」と思ったら、撮って送るだけ。**

不審な電話・メール・SMS・SNS・ハガキの内容を、生成AIと東京都のオープンデータで見立てる詐欺被害防止サービスです。
都知事杯オープンデータ・ハッカソン2026 応募作品。

🔗 **デモ**: https://sagikamo.sagikanchi.workers.dev

## 特徴

- **4つの入口**: 電話チェック（ボタンをえらぶだけ・文字入力不要）／カメラ撮影（ハガキ・別端末の画面）／文面貼り付け／音声入力。リテラシーを問わず使える設計
- **判定 × 実データ**: AIの見立て（手口の型・危険度・根拠）に、警視庁オープンデータによる「あなたの街の認知件数」を必ず併記
- **断定しない**: 「詐欺です/ではありません」とは言わない。3段階の見立て＋根拠＋次にすべき行動（110/#9110/188）を提示
- **リスクマップ**: 62区市町村を全年代/高齢者別のリスク指数で色分け。区市町村内の町丁トップ5も表示
- **まもるカード**: 判定結果・手口図鑑から家族向けの注意喚起画像を生成し、LINE等で共有
- **体験**: 詐欺師役とのやり取りを選択式チャットで練習し、だまされにくさを S〜D のランクでふりかえる（文字入力・ログイン不要）
- **プライバシー**: 貼り付けた文面・画像はその場で判定して破棄。サーバー・ログに保存しない

## 使用データ（東京都オープンデータ）

| データ | 提供元 | 用途 |
|---|---|---|
| 区市町村の町丁別、罪種別及び手口別認知件数（月累計） | 警視庁 | 地域の詐欺認知件数・町丁ランキング |
| 住民基本台帳による東京都の世帯と人口（町丁別・年齢別） | 東京都総務局 | リスク指数の分母（全年代・65歳以上人口） |
| 高齢者等の異変に気付いた際の区市町村連絡先一覧 | 東京都福祉局 | 区市町村別の相談窓口 |
| 手口分類（知識ベース） | 警察庁・警視庁 公表資料 | 判定・手口図鑑 |

地図境界: 国土交通省 国土数値情報（行政区域データ）を加工して使用。

## 技術構成

- フロント: React (Vite) + MapLibre GL JS
- バック: Cloudflare Workers（静的配信＋判定プロキシAPI）
- 判定: LLM（構造化出力・enumで断定表現を構造的に排除）
- データ: 月次バッチで取得・検算した静的JSON（リクエスト時に外部APIを直叩きしない）

## 開発

```bash
npm install
# .dev.vars に ANTHROPIC_API_KEY=... を設定（コミット禁止）
npm run dev             # 開発サーバー（判定API内蔵）
npm run fetch-opendata  # オープンデータ取得
npm run build-stats     # 統計JSON生成
npm run verify-stats    # 独立検算（27項目）
npm run eval            # 判定精度評価（テストセット）
npm run deploy          # ビルド＆Cloudflareへデプロイ
```

詳細は `CLAUDE.md`（開発ルール）、`docs/spec.md`（仕様）、`docs/data.md`（データ調査）を参照。

## 注意事項

- 判定はAIによる「見立て」であり、詐欺かどうかを断定するものではありません
- 統計値はすべて出典付きの公開データに基づきます（画面に出典・取得日を表示）
- 相談窓口: 110（緊急）／#9110（警察相談専用電話）／188（消費者ホットライン）

## 匿名統計カウンタ（Phase 統計）

判定のたびに「月×区市町村×手口×危険度×チャネル」の件数だけをD1に加算します（本文・userId等は保存しません）。

- 集計API: `GET /api/counts?month=YYYY-MM`（5件未満のセルは `n: null` に抑制）／`GET /api/counts.csv`（Excel対応CSV）／`GET /api/counts/export`（要 `Authorization: Bearer <STATS_ADMIN_TOKEN>`・抑制なし）
- 必要なシークレット:
  ```sh
  npx wrangler secret put WARD_SALT --env staging          # LINE userIdハッシュ用（本番は --env なし）
  npx wrangler secret put STATS_ADMIN_TOKEN --env staging  # export認証用
  ```
- D1マイグレーション適用:
  ```sh
  npx wrangler d1 migrations apply sagikamo-stats-staging --env staging --remote
  npx wrangler d1 migrations apply sagikamo-stats --remote   # 本番
  ```
- 電話チェックの統計（番号帯 × 名乗られた組織。番号そのものは保存しない）:
  `GET /api/counts/phone?month=YYYY-MM`／`GET /api/counts/phone.csv`／`GET /api/counts/phone/export`（要Bearer認証）。
  テーブルは `counts_phone`（マイグレーション `0002_counts_phone.sql`）
- 番号帯のルールは `data/config/phone_rules.json` に一元化（上から順に評価。ルールの追加・更新はこのファイルのみ）
- 手動確認:
  ```sh
  npx wrangler d1 execute sagikamo-stats-staging --env staging --remote \
    --command "SELECT ym, ward, technique, risk, SUM(n) FROM counts GROUP BY 1,2,3,4"
  ```

## 体験機能

詐欺のやり取りを選択式チャットで練習する機能です（仕様: `docs/IMPLEMENTATION.md`）。
機能フラグが有効なビルドでのみ表示されます。本番では 2026年12月28日から有効にしています。

- フラグ: `VITE_FEATURE_GAME=1`（ビルド時の環境変数）。`npm run deploy`（本番）・`npm run deploy:staging`・`npm run dev:game` で有効になります。
  `npm run dev` と、フラグなしの `npm run build` では無効で、体験機能のコード・文言・写真は成果物に入りません。
- 画面: `#/game`（体験トップ）→ 導入 → チャット → 結末 → ふりかえり → 成績。フッターは「判定／マップ／体験／図鑑／相談」の5タブになります。
  台本に `partners` があるシナリオ（SNS型ロマンス詐欺）は、導入のあとに相手えらび（`…/partner`）とマッチング（`…/match`）をはさみます。
  文中の `{name}` `{me}` はえらんだ相手の名前と一人称に置き換わり、`prologue: true` の選択（雑談パート）は採点にも回数にも数えません。
  ヘッダーの親密度メーターは演出で、採点には使いません。
- 遊び方は2つ: 手口をえらんで1本だけ（`#/game/:id`）と、おまかせで3本チャレンジ（`#/game/challenge/1`〜`3`、総合成績は `#/game/challenge/result`）。
  3本チャレンジは出題順が固定で、途中経過は保存しません（中断・戻る操作で体験トップへ戻り、再開はできません）。
- 台本: `src/game/scenarios/*.json`（文面は人間が管理）。`npm run validate:scenarios` で検証します。
  `scoreRange` は `node src/game/validate.mjs --write <ファイル>` が書き込みます（手で編集しない）。
- 採点: `src/game/scoring.ts`（端末内で完結）。単体テストは `npm run test`。
- 保存: 成績は端末内（localStorage の `sagikamo.game.v1`）のみ。プレイ内容はサーバーに保存しません。
  3本チャレンジの総合成績は同じキーの `challenge` に〔ランク／点数／プレイ日時〕だけを持ち、サーバーへは送りません
  （集計APIへ送るのは、1本プレイと同じくシナリオ1本分ずつ）。えらんだ相手は端末内に保存しません。
- 匿名集計: `POST /api/game/result`。KV `GAME_KV`（テスト環境にだけ紐づけ）に
  〔シナリオ×相手ID／選択肢／結末／ランク〕の件数だけを加算します。本番には紐づけがないため404になり、何も記録しません
  （画面は送信の失敗を無視するので、体験はそのまま遊べます）。
  相手IDは台本の `partners` にある分類ID（`aoi` など）で、プレイした人の情報ではありません。
  件数の確認: `npx wrangler kv key list --binding GAME_KV --env staging --remote`
- 登場人物の写真: `src/game/public/game/partners/` の人物写真4枚（`aoi-profile.jpg` `aoi-selfie.jpg` `minami-profile.jpg` `minami-selfie.jpg`）は、
  すべてAIで生成した実在しない人物です（2026年12月に生成。720×1080。これより大きな版は置きません）。
  - 体験機能の中だけで使います。OGP画像、シェア画像、ストアや告知用の画像には使いません。
  - `public/` には置きません。`public/` は機能フラグが無効のビルドにもそのまま入るためです。
    `src/server/game_public.ts` が、フラグが有効なときだけ `/game/partners/…` として配信・出力します。
  - 景色と昼食の写真4枚（`aoi-morning.jpg` `aoi-lunch.jpg` `minami-morning.jpg` `minami-lunch.jpg`。960×720）は、2026年12月28日に受領したものです。
    人物は写っていません。4枚ともAIで作ったものです（2026年12月28日に提供者に確認。ふりかえりの種明かしの「送られてきた写真も、AIで作ったものだよ」と合っています）。
    人物写真と同じく、体験機能の中だけで使います。
  - 景色と昼食の写真は相手ごとに出し分けます。台本の `partners[].assets` に、シナリオ共通の `assets` と同じキー（`photo.morning` `photo.lunch`）でパスを書くと、その相手のときはそちらを使います。
    相手ごとの指定がないときはシナリオ共通の `assets`（`photo-morning.jpg` `photo-lunch.jpg`。ファイルは置いていません）を使い、ファイルがなければ同じ大きさ（横4:縦3）の無地の枠を表示します。
