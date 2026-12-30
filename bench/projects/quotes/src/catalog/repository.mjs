import { PRODUCTS } from './products.mjs';
import { indexBy } from '../lib/collections.mjs';

const bySku = indexBy(PRODUCTS, (p) => p.sku);
export const findProduct = (sku) => bySku.get(sku);
export const inCategory = (category) => PRODUCTS.filter((p) => p.category === category);
