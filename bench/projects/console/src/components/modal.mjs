import { esc } from '../lib/html.mjs';

export const modal = ({ title, body }) =>
  `<div class="modal"><h2>${esc(title)}</h2>${body}</div>`;
