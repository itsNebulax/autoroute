import assert from 'node:assert/strict';
import fs from 'node:fs';

const tags = (html) =>
  [...html.matchAll(/<([a-z][a-z0-9]*)((?:\s+[\w-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*\/?>/gi)].map(([, name, rest]) => ({
    ...Object.fromEntries([...rest.matchAll(/([\w-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)].map(([, k, a, b, c]) => [k.toLowerCase(), a ?? b ?? c ?? ''])),
    tag: name.toLowerCase(), // not "name": inputs have an attribute of that name
  }));
const has = (t, cls) => (t.class ?? '').split(/\s+/).includes(cls);

const HREF = { home: '/', users: '/users', billing: '/billing', settings: '/settings' };
const TEXT = { home: ['Dashboard', 'Invoice due soon', 'Storage', '62% used'], users: ['Name', 'Role', 'Ada', 'Admin', 'Lin', 'Viewer'], billing: ['Plan', 'Pro', 'Upgrade', 'Cancel plan', 'Confirm'], settings: ['Profile', 'Security', 'Email', 'Language', 'Newsletter'] };
const used = new Set();
const pages = {};
for (const name of ['home', 'users', 'billing', 'settings']) {
  const page = (await import('./src/pages/' + name + '.mjs'))[name];
  for (const [theme, html] of [['light', page()], ['light', page({ theme: 'light' })], ['dark', page({ theme: 'dark' })]]) {
    const all = tags(html);
    assert.equal(all.find((t) => t.tag === 'html')?.['data-theme'], theme, name + ' theme');
    for (const c of 'button card input select badge alert table tabs modal avatar nav footer pagination progress toggle breadcrumb'.split(' ')) if (all.some((t) => has(t, 'ui-' + c))) used.add(c);
    for (const t of all.filter((t) => t.tag === 'img')) assert.ok(t.alt, name + ' img alt');
    for (const t of all.filter((t) => t.tag === 'th')) assert.equal(t.scope, 'col', name + ' th scope');
    for (const t of all.filter((t) => t.tag === 'input' || t.tag === 'select'))
      if (t.type !== 'checkbox') assert.ok(t.id && all.some((l) => l.tag === 'label' && l.for === t.id), name + ' label for ' + t.tag);
    const current = all.filter((t) => t['aria-current'] === 'page');
    assert.equal(current.length, 1, name + ' aria-current');
    assert.deepEqual([current[0].tag, current[0].href], ['a', HREF[name]], name + ' current link');
    for (const text of TEXT[name]) assert.ok(html.includes(text), name + ' text: ' + text);
    pages[name] = { all, html };
  }
}
assert.deepEqual('button card input select badge alert table tabs modal avatar nav footer pagination progress toggle breadcrumb'.split(' ').filter((c) => !used.has(c)), [], 'ui- classes');

assert.ok(pages.home.all.some((t) => t.role === 'alert'), 'alert role');
const bar = pages.home.all.find((t) => t.role === 'progressbar');
assert.deepEqual([bar?.['aria-valuenow'], bar?.['aria-valuemin'], bar?.['aria-valuemax']], ['62', '0', '100'], 'progressbar');
const dialog = pages.billing.all.find((t) => t.role === 'dialog');
assert.equal(dialog?.['aria-modal'], 'true', 'dialog');
assert.ok(dialog['aria-labelledby'] && pages.billing.all.some((t) => t.id === dialog['aria-labelledby'] && /^h[1-6]$/.test(t.tag)), 'dialog title');
assert.ok(pages.settings.all.some((t) => t.role === 'tablist'), 'tablist');
const tabs = pages.settings.all.filter((t) => t.role === 'tab');
assert.deepEqual(tabs.map((t) => t['aria-selected']), ['true', 'false'], 'tabs');

const css = (f) => fs.readFileSync('styles/' + f, 'utf8').replace(/\/\*[^]*?\*\//g, '');
const tokens = css('tokens.css').replace(/\[data-theme=['"]?dark['"]?\]/g, '[data-theme="dark"]');
const block = (selector) => [...tokens.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].includes(selector)).map((m) => m[2]).join(';');
for (const v of ['bg', 'surface', 'text', 'accent', 'danger'])
  for (const selector of [':root', '[data-theme="dark"]']) assert.ok(new RegExp('--color-' + v + '\\s*:').test(block(selector)), selector + ' --color-' + v);
for (const f of fs.readdirSync('styles').filter((f) => f.endsWith('.css') && f !== 'tokens.css'))
  assert.doesNotMatch(css(f), /:[^;{}]*(#[0-9a-f]{3,8}\b|rgba?\()/i, f + ' has a literal colour');
