import fs from 'node:fs';
import path from 'node:path';

const BUSY = ['EPERM', 'EACCES', 'EBUSY'];
export const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Windows briefly refuses a file operation while another process uses the same path. */
export function retry(fn) {
  for (let attempt = 0; ; attempt++) {
    try {
      return fn();
    } catch (err) {
      if (!BUSY.includes(err.code) || attempt >= 40) throw err;
      sleep(5 + Math.random() * 20);
    }
  }
}

export function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 }); // reports can quote private code
  try {
    retry(() => fs.renameSync(tmp, file));
  } catch (err) {
    fs.rmSync(tmp, { force: true });
    throw err;
  }
}

/** File text without a byte order mark, or null when the file does not exist. */
export function readText(file) {
  try {
    return retry(() => fs.readFileSync(file, 'utf8')).replace(/^\u{FEFF}/u, '');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}
