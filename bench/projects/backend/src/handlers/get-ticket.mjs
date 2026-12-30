import { db } from '../db.mjs';
import { NotFound } from '../errors.mjs';

export function getTicket(id, cb) {
  db.find('tickets', id, (err, row) => {
    if (err) return cb(err);
    if (!row) return cb(new NotFound('ticket ' + id));
    cb(null, row);
  });
}
