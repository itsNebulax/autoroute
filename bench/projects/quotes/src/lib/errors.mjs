export class QuoteError extends Error {}
export const fail = (message) => {
  throw new QuoteError(message);
};
