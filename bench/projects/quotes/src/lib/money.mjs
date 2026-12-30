export const round = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const format = (n) => round(n).toFixed(2);
