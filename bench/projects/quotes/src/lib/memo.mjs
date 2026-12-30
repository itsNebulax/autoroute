export function memo(fn) {
  const cache = new Map();
  return (...args) => {
    const [key] = args;
    if (!cache.has(key)) cache.set(key, fn(...args));
    return cache.get(key);
  };
}
