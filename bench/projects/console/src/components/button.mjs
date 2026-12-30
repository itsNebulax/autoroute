import { esc } from '../lib/html.mjs';

export const button = ({ label, kind = 'primary' }) =>
  `<button type="button" class="btn btn-${kind}">${esc(label)}</button>`;
