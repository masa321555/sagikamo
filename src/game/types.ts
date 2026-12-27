// サギカモ 詐欺体験ゲーム：シナリオスキーマ v1
// 方針：シナリオは静的JSON。採点はクライアント側で完結し、サーバーへは件数集計用の匿名データだけ送る。

/** 選択肢が突いている心理（弱点タイプ診断に使う）。安全な選択肢には付けない */
export type PsychTag = 'urgency' | 'authority' | 'greed' | 'affection' | 'fear';

/** 選択した行動の種類（「行動の質」の集計と匿名集計に使う） */
export type ActionType =
  | 'comply'   // 相手の要求に従う
  | 'engage'   // 判断を保留してやり取りを続ける
  | 'verify'   // 公式情報・第三者で確認する
  | 'consult'  // 家族・友人・相談窓口に相談する
  | 'ignore';  // 無視・ブロック・退会する

export type Outcome =
  | 'safe'    // 金銭・個人情報を渡す前に離脱
  | 'narrow'  // 一部被害あり、途中で気づいて止めた
  | 'victim'; // 最後まで気づかず被害

export type Channel = 'line' | 'sms' | 'dm' | 'phone' | 'mail';

export interface Choice {
  id: string;
  text: string;
  next: string;
  /** -3〜+3。マイナス＝詐欺師の思うつぼ、プラス＝身を守る行動 */
  score: number;
  action: ActionType;
  /** score < 0 の選択肢には必須 */
  tag?: PsychTag;
  /** 親密度メーターの増分（0〜100の合計で表示。採点には使わない） */
  affinity?: number;
}

export interface MessageNode {
  type: 'message';
  /** scammer＝詐欺師役 / other＝サクラなど第三者 / system＝ナレーション */
  from: 'scammer' | 'other' | 'system';
  /** from が other のときの表示名 */
  name?: string;
  /** 1要素＝1吹き出し。順番に表示する。{name}＝えらんだ相手の名前、{me}＝相手の一人称に置き換える */
  texts: string[];
  /** texts をすべて表示したあとに届く画像。キーは partner.profile / partner.selfie / Scenario.assets のキー */
  images?: string[];
  /** この場面から画面の見た目を切り替える（app＝マッチングアプリ風、line＝メッセージアプリ風） */
  scene?: Scene;
  next: string;
}

export interface ChoiceNode {
  type: 'choice';
  /** 採点しない雑談パート。選択肢はすべて0点で、えらんだ回数にも数えない */
  prologue?: boolean;
  choices: Choice[];
}

export interface EndNode {
  type: 'end';
  outcome: Outcome;
  /** 結末のナレーション */
  text: string;
}

export type Scene = 'app' | 'line';

/** えらべる相手（ロマンス詐欺など、相手をえらんで始めるシナリオ用） */
export interface Partner {
  id: string;
  name: string;
  age: number;
  job: string;
  /** プロフィールカードのひとこと */
  bio: string;
  interests: string[];
  /** 台本の {me} に入る一人称（私／僕 など） */
  firstPerson: string;
  profileImage: string;
  selfieImage: string;
  /** この相手のときだけ使う画像（キー → パス）。Scenario.assets と同じキーなら、こちらを優先する */
  assets?: Record<string, string>;
  /** カードで顔の大きさをそろえるための拡大率（1＝そのまま） */
  profileZoom?: number;
}

export type ScenarioNode = MessageNode | ChoiceNode | EndNode;

export interface ReviewPoint {
  /** 見抜くポイントの見出し */
  title: string;
  /** サギカモくんの解説 */
  body: string;
  /** このポイントが現れるノード（振り返りで該当メッセージをハイライトする） */
  nodeId: string;
}

export interface Scenario {
  id: string;
  version: number;
  title: string;
  /** 図鑑の手口カテゴリと揃える */
  category: string;
  channel: Channel;
  /** 一覧と導入に出す種別の表示名。channel の標準の表示名では伝わらないときだけ指定する（例: 途中で別のサービスに移る話） */
  channelLabel?: string;
  difficulty: 1 | 2 | 3;
  /** 開始前に表示する状況説明 */
  intro: string;
  scammer: { name: string; role: string };
  /** 台本の元にした公開事例。ふりかえりの最後に「参考」として表示する */
  reference?: { title: string; url: string };
  /** えらべる相手。あると、導入のあとに相手えらびとマッチングの画面をはさむ */
  partners?: Partner[];
  /** images で使う共通画像（キー → パス） */
  assets?: Record<string, string>;
  /** 最初の画面の見た目。なければ line */
  startScene?: Scene;
  startNodeId: string;
  nodes: Record<string, ScenarioNode>;
  review: {
    /** ふりかえりの最初に見せる種明かし。{name} {me} を置き換える */
    reveal?: string[];
    points: ReviewPoint[];
    /** 実際に同じ状況になったときの行動 */
    advice: string;
  };
  /** validate.mjs が全経路を探索して書き込む。正規化スコアの計算に使う */
  scoreRange?: { min: number; max: number };
}

/** 1シナリオのプレイ記録（localStorageに保存） */
export interface PlayLog {
  scenarioId: string;
  scenarioVersion: number;
  /** えらんだ相手のID（partners があるシナリオのみ） */
  partnerId?: string;
  /** 選んだ選択肢のIDを順番に */
  choiceIds: string[];
}

export type Rank = 'S' | 'A' | 'B' | 'C' | 'D';

export interface ScenarioResult {
  scenarioId: string;
  outcome: Outcome;
  rawScore: number;
  /** 0〜100 */
  normalized: number;
  /** 終了までに答えた選択の回数（雑談パートは数えない） */
  turns: number;
  /** 親密度メーターの最終値（0〜100） */
  affinity: number;
  tagCounts: Partial<Record<PsychTag, number>>;
  actionCounts: Partial<Record<ActionType, number>>;
}

export interface GameResult {
  rank: Rank;
  /** 0〜100（シナリオ平均） */
  score: number;
  /** 最も多く突かれた心理。一度も引っかからなければ null */
  weakness: PsychTag | null;
  scenarios: ScenarioResult[];
}
