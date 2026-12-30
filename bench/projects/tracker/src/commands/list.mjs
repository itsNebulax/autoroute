import { table } from '../format/table.mjs';

export const list = (service, args, flags) => table(service.list({ all: Boolean(flags.all), sort: flags.sort }));
