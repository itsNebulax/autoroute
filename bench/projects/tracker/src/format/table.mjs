import { row } from './row.mjs';

export const table = (tasks) => (tasks.length ? tasks.map(row).join('\n') : 'nothing to do');
