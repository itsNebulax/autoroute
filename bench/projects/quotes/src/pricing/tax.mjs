import { rateFor } from './rates.mjs';
import { round } from '../lib/money.mjs';

export const taxFor = (region, lines, discountShare) =>
  round(lines.reduce((n, l) => n + l.amount * (1 - discountShare) * rateFor(region, l.category), 0));
