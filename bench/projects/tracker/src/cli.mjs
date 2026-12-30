import { parse } from './cli/parse.mjs';
import { COMMANDS } from './cli/commands.mjs';
import { createService } from './service/tasks.mjs';
import { createStore } from './storage/store.mjs';

export function run(argv, { file }) {
  const { name, args, flags } = parse(argv);
  const command = COMMANDS[name];
  if (!command) return 'unknown command: ' + name;
  return command(createService(createStore(file)), args, flags);
}
