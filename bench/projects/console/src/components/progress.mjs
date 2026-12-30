import { esc } from '../lib/html.mjs';

export const progress = ({ value, label }) =>
  `<div class="progress"><div class="progress-fill" style="width:${value}%"></div><span>${esc(label)}</span></div>`;
