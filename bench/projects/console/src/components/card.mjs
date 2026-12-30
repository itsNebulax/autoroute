import { esc } from '../lib/html.mjs';

export const card = ({ title, body }) =>
  `<section class="card"><h2>${esc(title)}</h2>${body}</section>`;
