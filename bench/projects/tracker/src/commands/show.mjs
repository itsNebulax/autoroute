import { requireArg, missing } from '../lib/errors.mjs';
import { row } from '../format/row.mjs';

export function show(service, [id]) {
  const problem = requireArg(id, 'id');
  if (problem) return problem;
  const task = service.get(Number(id));
  return task ? row(task) : missing(id);
}
