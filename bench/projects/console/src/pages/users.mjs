import { layout } from '../layout.mjs';
import { table } from '../components/table.mjs';
import { pagination } from '../components/pagination.mjs';
import { avatar } from '../components/avatar.mjs';
import { breadcrumb } from '../components/breadcrumb.mjs';

export const users = () =>
  layout('Users', '/users', breadcrumb({ trail: ['Home', 'Users'] }) + avatar({ src: '/me.png', name: 'Ada' }) + table({ columns: ['Name', 'Role'], rows: [['Ada', 'Admin'], ['Lin', 'Viewer']] }) + pagination({ page: 1, pages: 3 }));
