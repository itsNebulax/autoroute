import { esc } from '../lib/html.mjs';

export const toggle = ({ name, label, on }) =>
  `<label class="toggle"><input type="checkbox" name="${esc(name)}"${on ? ' checked' : ''}>${esc(label)}</label>`;
