import { TABLES } from './data.mjs';

export const db = {
  find(table, id, cb) {
    setImmediate(() => cb(null, TABLES[table].find((r) => r.id === id)));
  },
  where(table, test, cb) {
    setImmediate(() => cb(null, TABLES[table].filter(test)));
  },
};
