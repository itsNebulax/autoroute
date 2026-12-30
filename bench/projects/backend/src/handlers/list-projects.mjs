import { db } from '../db.mjs';

export function listProjects(ownerId, options, cb) {
  if (typeof options === 'function') {
    cb = options;
    options = {};
  }
  db.where('projects', (r) => r.ownerId === ownerId && (options.all || r.active), (err, rows) => {
    if (err) return cb(err);
    cb(null, rows.map((r) => r.title));
  });
}
