// node bench/summary.mjs [results.jsonl]: per task and arm, passes/runs, cost min/median/max, median seconds and tokens;
// then per arm, passes per dollar, where failed and cut-off runs are paid for too.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const file = process.argv[2] ?? path.join(process.env.BENCH_DIR ?? path.join(os.homedir(), '.autoroute-bench'), 'results.jsonl');
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const all = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const groups = Map.groupBy(all, (r) => `${r.task} ${r.arm}`);
const sum = (a) => a.reduce((n, v) => n + v, 0);
const known = (rows) => rows.flatMap((r) => (r.tokens == null ? [] : [r.tokens]));
for (const [name, rows] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  // Unknown costs (cut-off or failed runs) are counted, never mixed into the statistics.
  const costs = rows.flatMap((r) => (r.cost == null ? [] : [r.cost]));
  const money = costs.length ? [Math.min(...costs), median(costs), Math.max(...costs)].map((c) => c.toFixed(3)).join('/') : '-';
  const unknown = rows.length - costs.length;
  console.log(`${name.padEnd(22)} pass ${rows.filter((r) => r.passed).length}/${rows.length}  $ ${money}${unknown ? ` (${unknown} unknown)` : ''}  ${median(rows.map((r) => r.seconds))}s  ${known(rows).length ? median(known(rows)) : '-'} tok`);
}

console.log('\nper arm (arms with different tasks or run counts are not comparable)');
for (const [arm, rows] of Map.groupBy(all, (r) => r.arm)) {
  const measured = sum(rows.map((r) => r.cost ?? 0));
  const reserved = sum(rows.filter((r) => r.cost == null).map((r) => r.reserved ?? Number(process.env.BENCH_PER_RUN ?? 0.8)));
  const passes = rows.filter((r) => r.passed).length;
  const total = measured + reserved;
  console.log(`${arm.padEnd(12)} pass ${passes}/${rows.length}  $${measured.toFixed(3)} measured + $${reserved.toFixed(3)} reserved  ${total ? (passes / total).toFixed(2) : '-'} passes/$  ${sum(rows.map((r) => r.seconds))}s  ${known(rows).length ? sum(known(rows)) : '-'} tok${known(rows).length < rows.length ? ` (${rows.length - known(rows).length} without tokens)` : ''}`);
}
