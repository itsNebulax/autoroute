import { layout } from '../layout.mjs';
import { card } from '../components/card.mjs';
import { badge } from '../components/badge.mjs';
import { button } from '../components/button.mjs';
import { modal } from '../components/modal.mjs';

export const billing = () =>
  layout('Billing', '/billing', card({ title: 'Plan', body: badge({ text: 'Pro' }) + button({ label: 'Upgrade' }) }) + modal({ title: 'Cancel plan', body: button({ label: 'Confirm', kind: 'danger' }) }));
