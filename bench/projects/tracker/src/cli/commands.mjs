import { add } from '../commands/add.mjs';
import { list } from '../commands/list.mjs';
import { done } from '../commands/done.mjs';
import { remove } from '../commands/remove.mjs';
import { show } from '../commands/show.mjs';
import { tag } from '../commands/tag.mjs';
import { stats } from '../commands/stats.mjs';
import { exportTasks } from '../commands/export.mjs';

export const COMMANDS = { add, list, done, remove, show, tag, stats, export: exportTasks };
