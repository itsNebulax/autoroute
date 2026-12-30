import { esc } from '../lib/html.mjs';

export const tabs = ({ items, active }) =>
  `<div class="tabs">${items.map((i) => `<button type="button" class="tab${i === active ? ' is-active' : ''}">${esc(i)}</button>`).join('')}</div>`;
