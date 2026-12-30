import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function getDevice(id, cb) {
  db.find('devices', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('device ' + id));
    cb(null, row);
  });
}
