const BY = {
  id: (a, b) => a.id - b.id,
  title: (a, b) => a.title.localeCompare(b.title),
};

export const sorted = (tasks, key) => [...tasks].sort(BY[key] ?? BY.id);
