// シナリオJSONの検証と scoreRange の書き込み
// 使い方: node validate.mjs scenarios/*.json   （--write で scoreRange をファイルに保存）
import { readFileSync, writeFileSync } from 'node:fs';

const TAGS = ['urgency', 'authority', 'greed', 'affection', 'fear'];
const ACTIONS = ['comply', 'engage', 'verify', 'consult', 'ignore'];
const args = process.argv.slice(2);
const write = args.includes('--write');
let failed = false;

for (const file of args.filter((a) => !a.startsWith('--'))) {
  const s = JSON.parse(readFileSync(file, 'utf8'));
  const errors = [];
  const visited = new Set();
  const paths = []; // { score, turns, outcome }
  const choiceIds = new Set();

  const walk = (id, score, turns, trail) => {
    const node = s.nodes[id];
    if (!node) { errors.push(`存在しないノードへの参照: ${id}`); return; }
    if (trail.includes(id)) { errors.push(`ループ: ${[...trail, id].join(' → ')}`); return; }
    visited.add(id);
    const next = [...trail, id];
    if (node.type === 'message') {
      if (!node.texts?.length) errors.push(`${id}: texts が空`);
      if (node.from === 'other' && !node.name) errors.push(`${id}: from=other には name が必要`);
      walk(node.next, score, turns, next);
    } else if (node.type === 'choice') {
      if (node.choices.length < 2) errors.push(`${id}: 選択肢は2つ以上`);
      for (const c of node.choices) {
        if (!Number.isInteger(c.score) || c.score < -3 || c.score > 3) errors.push(`${c.id}: score は -3〜3 の整数`);
        if (!ACTIONS.includes(c.action)) errors.push(`${c.id}: action が不正`);
        if (c.score < 0 && !TAGS.includes(c.tag)) errors.push(`${c.id}: マイナスの選択肢には tag が必要`);
        if (c.score >= 0 && c.tag) errors.push(`${c.id}: 0以上の選択肢に tag は付けない`);
        walk(c.next, score + c.score, turns + 1, next);
      }
    } else if (node.type === 'end') {
      paths.push({ score, turns, outcome: node.outcome });
    } else {
      errors.push(`${id}: type が不正`);
    }
  };
  walk(s.startNodeId, 0, 0, []);

  for (const node of Object.values(s.nodes)) {
    if (node.type !== 'choice') continue;
    for (const c of node.choices) {
      if (choiceIds.has(c.id)) errors.push(`選択肢IDの重複: ${c.id}`);
      choiceIds.add(c.id);
    }
  }
  for (const id of Object.keys(s.nodes)) if (!visited.has(id)) errors.push(`到達できないノード: ${id}`);
  for (const p of s.review.points) if (!s.nodes[p.nodeId]) errors.push(`review の nodeId が不正: ${p.nodeId}`);
  if (!paths.some((p) => p.outcome === 'victim')) errors.push('victim で終わる経路がない');
  if (!paths.some((p) => p.outcome === 'safe')) errors.push('safe で終わる経路がない');

  const scores = paths.map((p) => p.score);
  const range = { min: Math.min(...scores), max: Math.max(...scores) };
  console.log(`\n${file}`);
  if (errors.length) {
    failed = true;
    for (const e of new Set(errors)) console.log(`  NG ${e}`);
    continue;
  }
  const count = (o) => paths.filter((p) => p.outcome === o).length;
  console.log(`  OK ノード ${Object.keys(s.nodes).length} / 経路 ${paths.length}（safe ${count('safe')}, narrow ${count('narrow')}, victim ${count('victim')}）`);
  console.log(`  スコア範囲 ${range.min}〜${range.max} / 選択回数 ${Math.min(...paths.map((p) => p.turns))}〜${Math.max(...paths.map((p) => p.turns))}`);
  if (write) {
    s.scoreRange = range;
    writeFileSync(file, JSON.stringify(s, null, 2) + '\n');
    console.log('  scoreRange を書き込みました');
  }
}
process.exit(failed ? 1 : 0);
