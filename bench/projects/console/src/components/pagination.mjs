export const pagination = ({ page, pages }) =>
  `<div class="pager">${Array.from({ length: pages }, (_, i) => `<a href="?page=${i + 1}">${i + 1}</a>`).join('')}</div>`;
