// node bench/summary.mjs [results.jsonl]: per task and arm, passes/runs, cost min/median/max, median seconds.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const file = process.argv[2] ?? path.join(process.env.BENCH_DIR ?? path.join(os.homedir(), '.autoroute-bench'), 'results.jsonl');
const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const groups = Map.groupBy(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)), (r) => `${r.task} ${r.arm}`);
for (const [name, rows] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
  // Unknown costs (cut-off or failed runs) are counted, never mixed into the statistics.
  const costs = rows.flatMap((r) => (r.cost == null ? [] : [r.cost]));
  const money = costs.length ? [Math.min(...costs), median(costs), Math.max(...costs)].map((c) => c.toFixed(3)).join('/') : '-';
  const unknown = rows.length - costs.length;
  console.log(`${name.padEnd(22)} pass ${rows.filter((r) => r.passed).length}/${rows.length}  $ ${money}${unknown ? ` (${unknown} unknown)` : ''}  ${median(rows.map((r) => r.seconds))}s`);
}
