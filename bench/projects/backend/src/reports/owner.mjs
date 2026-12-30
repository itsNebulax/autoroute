import { getUser } from '../handlers/get-user.mjs';
import { listProjects } from '../handlers/list-projects.mjs';
import { sumInvoices } from '../handlers/sum-invoices.mjs';

export function ownerReport(userId, cb) {
  getUser(userId, (err, user) => {
    if (err) return cb(err);
    listProjects(userId, (err2, projects) => {
      if (err2) return cb(err2);
      sumInvoices([1, 2, 3], (err3, total) => cb(err3, { name: user.name, projects, total }));
    });
  });
}
