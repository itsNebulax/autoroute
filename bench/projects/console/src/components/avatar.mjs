import { esc } from '../lib/html.mjs';

export const avatar = ({ src, name }) =>
  `<img class="avatar" src="${esc(src)}" data-name="${esc(name)}">`;
