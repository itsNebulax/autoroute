import { nextId } from '../lib/ids.mjs';
import { visible } from './filter.mjs';
import { sorted } from './sort.mjs';
import { count } from './stats.mjs';

export function createService(store) {
  const change = (id, apply) => {
    const data = store.load();
    const task = data.tasks.find((t) => t.id === id);
    if (!task) return false;
    apply(task, data);
    store.save(data);
    return true;
  };
  return {
    add(title) {
      const data = store.load();
      const task = { id: nextId(data), title, done: false, tags: [] };
      data.tasks.push(task);
      store.save(data);
      return task;
    },
    get: (id) => store.load().tasks.find((t) => t.id === id),
    list: (options) => sorted(visible(store.load().tasks, options), options.sort),
    complete: (id) => change(id, (t) => (t.done = true)),
    tag: (id, name) => change(id, (t) => t.tags.includes(name) || t.tags.push(name)),
    remove: (id) => change(id, (t, data) => data.tasks.splice(data.tasks.indexOf(t), 1)),
    stats: () => count(store.load().tasks),
  };
}
