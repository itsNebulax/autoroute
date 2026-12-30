import { requireArg, missing } from '../lib/errors.mjs';

export const remove = (service, [id]) => requireArg(id, 'id') ?? (service.remove(Number(id)) ? 'removed #' + id : missing(id));
