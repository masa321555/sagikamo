// 3本チャレンジの進捗表示（「1 / 3」）。プレイ中の各画面のヘッダー右端に置く。

export interface Progress {
  /** 何本目か（1始まり） */
  step: number;
  total: number;
}

export function GameProgress({ progress, bar = false }: { progress: Progress; bar?: boolean }) {
  return (
    <span className="game-progress">
      <span aria-hidden="true">
        {progress.step} / {progress.total}
      </span>
      <span className="sr-only">
        {progress.total}本中{progress.step}本目
      </span>
      {bar && (
        <span className="game-progress-bar" aria-hidden="true">
          {Array.from({ length: progress.total }, (_, i) => (
            <span key={i} className={`game-progress-seg${i < progress.step ? " game-progress-seg-on" : ""}`} />
          ))}
        </span>
      )}
    </span>
  );
}
