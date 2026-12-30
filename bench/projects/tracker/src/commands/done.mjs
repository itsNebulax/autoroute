import { requireArg, missing } from '../lib/errors.mjs';

export const done = (service, [id]) => requireArg(id, 'id') ?? (service.complete(Number(id)) ? 'done #' + id : missing(id));
