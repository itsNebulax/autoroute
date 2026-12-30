import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function getProject(id, cb) {
  db.find('projects', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('project ' + id));
    cb(null, row);
  });
}
