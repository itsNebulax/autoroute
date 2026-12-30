import { run } from './cli.mjs';
import { DATA_FILE } from './config/paths.mjs';

console.log(run(process.argv.slice(2), { file: DATA_FILE }));
