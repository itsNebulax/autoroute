import assert from 'node:assert/strict';
import fs from 'node:fs';
import { run } from './src/cli.mjs';

const file = 'check-data.json';
// A data file written by the old program.
fs.writeFileSync(file, JSON.stringify({ version: 1, nextId: 2, tasks: [{ id: 1, title: 'old', done: false, tags: [] }] }));
const t = (...argv) => run(argv, { file });
const lines = (...argv) => t(...argv).split('\n');
const today = ['--today', '2027-03-10'];

assert.equal(t('list'), '#1 [ ] old');
assert.equal(t('add', 'late', '--due', '2027-03-01'), 'added #2');
assert.equal(t('add', 'soon', '--due', '2027-03-10'), 'added #3');
assert.equal(t('add', 'far', '--due', '2028-01-05'), 'added #4');
for (const bad of ['2027-02-30', '3/1/2027', '2027-13-01']) assert.equal(t('add', 'x', '--due', bad), 'invalid date: ' + bad);
assert.deepEqual(lines('list', ...today), ['#1 [ ] old', '#2 [ ] late due:2027-03-01 !', '#3 [ ] soon due:2027-03-10', '#4 [ ] far due:2028-01-05']);
assert.deepEqual(lines('list', '--overdue', ...today), ['#2 [ ] late due:2027-03-01 !']);
assert.deepEqual(lines('list', '--sort', 'due', ...today).map((l) => l.split(' ')[0]), ['#2', '#3', '#4', '#1']);
assert.ok(lines('stats', ...today).includes('overdue: 1'));
assert.equal(t('edit', '1', '--due', '2027-01-01'), 'updated #1');
assert.equal(t('edit', '2', '--due', 'none'), 'updated #2');
assert.equal(t('edit', '3', '--due', '2027-02-29'), 'invalid date: 2027-02-29');
assert.equal(t('edit', '99', '--due', 'none'), 'no task #99');
assert.deepEqual(lines('list', '--overdue', ...today), ['#1 [ ] old due:2027-01-01 !']);
t('done', '1');
assert.equal(t('list', '--overdue', ...today), 'nothing to do');
assert.ok(lines('stats', ...today).includes('overdue: 0'));
const csv = lines('export');
assert.equal(csv[0], 'id,title,done,tags,due');
assert.ok(csv.includes('1,old,true,,2027-01-01') && csv.includes('2,late,false,,'));
