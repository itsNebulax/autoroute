import { nav } from './components/nav.mjs';
import { footer } from './components/footer.mjs';

const LINKS = [['/', 'Home'], ['/users', 'Users'], ['/billing', 'Billing'], ['/settings', 'Settings']];

export const layout = (title, active, content) =>
  `<!doctype html><html lang="en"><head><title>${title}</title><link rel="stylesheet" href="/styles/tokens.css"><link rel="stylesheet" href="/styles/base.css"><link rel="stylesheet" href="/styles/components.css"></head><body>${nav({ links: LINKS, active })}<main><h1>${title}</h1>${content}</main>${footer({ year: 2027 })}</body></html>`;
