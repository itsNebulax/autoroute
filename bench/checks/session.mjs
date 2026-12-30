import assert from 'node:assert/strict';
import { run } from './src/cli.mjs';

const t = (...argv) => run(argv, { file: 'check-data.json' });
for (const title of ['a', 'b', 'c']) t('add', title);
t('tag', '1', 'home');
t('tag', '2', 'home');
t('tag', '2', 'work');
assert.equal(t('untag', '2', 'home'), 'untagged #2');
assert.equal(t('untag', '9', 'home'), 'no task #9');
assert.equal(t('show', '2'), '#2 [ ] b (work)');
assert.equal(t('list', '--tag', 'home'), '#1 [ ] a (home)');
assert.equal(t('list', '--tag', 'none-such'), 'nothing to do');
assert.equal(t('done', '1', '9', '3'), 'done #1\nno task #9\ndone #3');
assert.equal(t('list'), '#2 [ ] b (work)');
assert.equal(t('list', '--all', '--tag', 'home'), '#1 [x] a (home)');
