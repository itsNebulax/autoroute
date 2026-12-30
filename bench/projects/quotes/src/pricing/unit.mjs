import { BULK } from '../config/discounts.mjs';
import { round } from '../lib/money.mjs';

export function unitPrice(product, qty) {
  const step = [...BULK].reverse().find((b) => qty >= b.from);
  return round(product.price * (1 - (step?.off ?? 0)));
}
