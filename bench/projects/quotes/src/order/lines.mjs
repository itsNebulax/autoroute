import { findProduct } from '../catalog/repository.mjs';
import { unitPrice } from '../pricing/unit.mjs';
import { round } from '../lib/money.mjs';

export const priceLines = (items) =>
  items.map(({ sku, qty }) => {
    const p = findProduct(sku);
    return { sku, qty, category: p.category, weight: p.weight * qty, amount: round(unitPrice(p, qty) * qty) };
  });
