const cell = (v) => (/[",\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v);

export const csv = (tasks) =>
  ['id,title,done,tags', ...tasks.map((t) => [t.id, t.title, t.done, t.tags.join(' ')].map((v) => cell(String(v))).join(','))].join('\n');
