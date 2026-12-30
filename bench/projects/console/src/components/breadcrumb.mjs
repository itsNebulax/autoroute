import { esc } from '../lib/html.mjs';

export const breadcrumb = ({ trail }) =>
  `<div class="crumbs">${trail.map(esc).join(' / ')}</div>`;
