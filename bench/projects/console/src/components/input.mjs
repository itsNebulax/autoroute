import { esc } from '../lib/html.mjs';

export const input = ({ name, label, value = '' }) =>
  `<div class="field"><span>${esc(label)}</span><input name="${esc(name)}" value="${esc(value)}"></div>`;
