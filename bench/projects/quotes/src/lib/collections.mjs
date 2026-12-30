export const indexBy = (list, key) => new Map(list.map((x) => [key(x), x]));
