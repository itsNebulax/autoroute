import { validateOrder } from './order/validate.mjs';
import { priceLines } from './order/lines.mjs';
import { discountFor } from './pricing/discount.mjs';
import { taxFor } from './pricing/tax.mjs';
import { shippingFor } from './shipping/cost.mjs';
import { round } from './lib/money.mjs';

export function quote(order) {
  validateOrder(order);
  const lines = priceLines(order.items);
  const subtotal = round(lines.reduce((n, l) => n + l.amount, 0));
  const discount = discountFor(order.customer, subtotal);
  const tax = taxFor(order.region, lines, discount / (subtotal || 1));
  const shipping = shippingFor(order.region, lines);
  return { subtotal, discount, tax, shipping, total: round(subtotal - discount + tax + shipping) };
}
