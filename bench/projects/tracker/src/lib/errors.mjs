export const requireArg = (value, name) => (value ? undefined : 'missing ' + name);
export const missing = (id) => 'no task #' + id;
