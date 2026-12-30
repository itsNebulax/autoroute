import { TIERS } from '../config/discounts.mjs';
import { round } from '../lib/money.mjs';

export const discountFor = (customer, subtotal) => round(subtotal * (TIERS[customer?.tier] ?? 0));
