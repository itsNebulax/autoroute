import { esc } from '../lib/html.mjs';

export const badge = ({ text, tone = 'info' }) =>
  `<span class="badge badge-${tone}">${esc(text)}</span>`;
