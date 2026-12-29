import { test } from 'node:test';
import assert from 'node:assert/strict';
import { failedBefore, fastRoute } from '../plugins/autoroute/lib/tier.mjs';

// A 600 character window lost requests in the middle of a pasted message.
const filler = 'some ordinary pasted text here. '.repeat(30);

test('a request and a failure report in the middle of a long message are seen', () => {
  assert.match(fastRoute(`${filler}Animate the castle door in blender.${filler}`, { delegate: 'tier' }, 'haiku').note ?? '', /opus-worker/);
  assert.equal(failedBefore(`${filler}I already tried that twice and it still fails. ${filler}`), true);
});
