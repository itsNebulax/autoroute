import { requireArg } from '../lib/errors.mjs';

export const add = (service, args) => requireArg(args.join(' '), 'title') ?? 'added #' + service.add(args.join(' ')).id;
