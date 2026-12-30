import { esc } from '../lib/html.mjs';

export const select = ({ name, label, options, value }) =>
  `<div class="field"><span>${esc(label)}</span><select name="${esc(name)}">${options.map((o) => `<option${o === value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
