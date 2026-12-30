import { quote } from '../index.mjs';
import { format } from '../lib/money.mjs';

export const summary = (orders) => orders.map((o) => o.region + ' ' + format(quote(o).total)).join('\n');
