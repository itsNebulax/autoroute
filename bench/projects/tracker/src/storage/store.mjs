import fs from 'node:fs';
import { EMPTY } from '../config/defaults.mjs';
import { migrate } from './migrate.mjs';

export const createStore = (file) => ({
  load: () => (fs.existsSync(file) ? migrate(JSON.parse(fs.readFileSync(file, 'utf8'))) : structuredClone(EMPTY)),
  save: (data) => fs.writeFileSync(file, JSON.stringify(data, null, 2)),
});
