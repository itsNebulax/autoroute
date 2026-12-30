import { REGIONS } from '../config/regions.mjs';
import { findProduct } from '../catalog/repository.mjs';
import { fail } from '../lib/errors.mjs';

export function validateOrder(order) {
  if (!order || !Array.isArray(order.items) || !order.items.length) fail('empty order');
  if (!REGIONS[order.region]) fail('unknown region ' + order.region);
  for (const { sku, qty } of order.items) {
    if (!findProduct(sku)) fail('unknown sku ' + sku);
    if (!Number.isInteger(qty) || qty < 1) fail('bad quantity for ' + sku);
  }
}
