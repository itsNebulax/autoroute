import { requireArg, missing } from '../lib/errors.mjs';

export function tag(service, [id, name]) {
  return requireArg(id, 'id') ?? requireArg(name, 'tag') ?? (service.tag(Number(id), name) ? 'tagged #' + id : missing(id));
}
