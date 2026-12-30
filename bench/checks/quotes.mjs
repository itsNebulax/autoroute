import assert from 'node:assert/strict';
import { quote } from './src/index.mjs';

// Tax is each line's own category rate, shipping the band of the order's total weight.
const cases = [
  [{"region":"north","items":[{"sku":"BK-1","qty":1}]}, {"subtotal":30,"discount":0,"tax":1.8,"shipping":4,"total":35.8}],
  [{"region":"north","items":[{"sku":"EL-2","qty":3},{"sku":"FD-2","qty":2}]}, {"subtotal":450,"discount":0,"tax":100.8,"shipping":15,"total":565.8}],
  [{"region":"south","items":[{"sku":"FD-1","qty":12},{"sku":"EL-1","qty":1}],"customer":{"tier":"gold"}}, {"subtotal":162.6,"discount":13.01,"tax":17.1,"shipping":15,"total":181.69}],
  [{"region":"north","items":[{"sku":"FD-1","qty":2}]}, {"subtotal":18,"discount":0,"tax":2.16,"shipping":4,"total":24.16}],
  [{"region":"isles","items":[{"sku":"BK-2","qty":30}],"customer":{"tier":"silver"}}, {"subtotal":324,"discount":9.72,"tax":15.71,"shipping":34,"total":363.99}],
  [{"region":"isles","items":[{"sku":"EL-2","qty":4}]}, {"subtotal":480,"discount":0,"tax":96,"shipping":34,"total":610}],
  [{"region":"south","items":[{"sku":"BK-2","qty":1},{"sku":"EL-2","qty":1}]}, {"subtotal":132,"discount":0,"tax":22.8,"shipping":7,"total":161.8}],
];
for (const [order, want] of [...cases, ...[...cases].reverse()]) assert.deepEqual(quote(order), want, JSON.stringify(order));
