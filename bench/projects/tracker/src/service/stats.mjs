export const count = (tasks) => ({
  open: tasks.filter((t) => !t.done).length,
  done: tasks.filter((t) => t.done).length,
});
