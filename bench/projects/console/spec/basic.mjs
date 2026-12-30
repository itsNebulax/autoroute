import assert from 'node:assert/strict';
import { home } from '../src/pages/home.mjs';

assert.ok(home().includes('Dashboard'));
console.log('ok');
