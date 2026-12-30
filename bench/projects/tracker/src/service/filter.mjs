export const visible = (tasks, { all }) => (all ? tasks : tasks.filter((t) => !t.done));
