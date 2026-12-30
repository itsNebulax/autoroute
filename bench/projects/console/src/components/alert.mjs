import { esc } from '../lib/html.mjs';

export const alert = ({ message }) =>
  `<div class="alert">${esc(message)}</div>`;
