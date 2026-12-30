import { layout } from '../layout.mjs';
import { tabs } from '../components/tabs.mjs';
import { input } from '../components/input.mjs';
import { select } from '../components/select.mjs';
import { toggle } from '../components/toggle.mjs';

export const settings = () =>
  layout('Settings', '/settings', tabs({ items: ['Profile', 'Security'], active: 'Profile' }) + input({ name: 'email', label: 'Email' }) + select({ name: 'lang', label: 'Language', options: ['en', 'de'], value: 'en' }) + toggle({ name: 'news', label: 'Newsletter', on: true }));
