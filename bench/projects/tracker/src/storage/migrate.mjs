import { SCHEMA_VERSION } from '../config/defaults.mjs';

export function migrate(data) {
  if (data.version > SCHEMA_VERSION) throw new Error('data file is newer than this program');
  return { ...data, version: SCHEMA_VERSION };
}
