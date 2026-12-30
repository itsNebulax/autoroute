import os from 'node:os';
import path from 'node:path';

export const DATA_FILE = path.join(os.homedir(), '.tracker.json');
