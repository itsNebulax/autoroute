import assert from 'node:assert/strict';
import { TABLES } from '../src/data.mjs';

assert.equal(TABLES.users.length, 3);
console.log('ok');
