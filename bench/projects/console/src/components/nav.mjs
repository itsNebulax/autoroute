import { esc } from '../lib/html.mjs';

export const nav = ({ links, active }) =>
  `<nav class="nav">${links.map(([href, text]) => `<a href="${href}" class="${href === active ? 'is-active' : ''}">${esc(text)}</a>`).join('')}</nav>`;
