import { layout } from '../layout.mjs';
import { card } from '../components/card.mjs';
import { progress } from '../components/progress.mjs';
import { alert } from '../components/alert.mjs';

export const home = () =>
  layout('Dashboard', '/', alert({ message: 'Invoice due soon' }) + card({ title: 'Storage', body: progress({ value: 62, label: '62% used' }) }));
