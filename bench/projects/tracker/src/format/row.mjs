export const row = (t) => '#' + t.id + ' [' + (t.done ? 'x' : ' ') + '] ' + t.title + (t.tags.length ? ' (' + t.tags.join(', ') + ')' : '');
