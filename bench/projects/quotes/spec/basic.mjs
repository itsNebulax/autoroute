import assert from 'node:assert/strict';
import { quote } from '../src/index.mjs';

assert.equal(quote({ region: 'north', items: [{ sku: 'BK-1', qty: 1 }] }).total, 35.8);
console.log('ok');
