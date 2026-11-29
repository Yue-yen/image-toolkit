import { routeFromPath } from './router.js';

const app = document.querySelector('#app');
let cleanup = () => {};
let renderToken = 0;

document.addEventListener('click', (event) => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[data-nav]');
  if (!link) return;
  const url = new URL(link.href, location.origin);
  if (url.origin !== location.origin) return;
  event.preventDefault();
  if (url.pathname === location.pathname) return;
  history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
  render();
});

window.addEventListener('popstate', () => {
  render();
});

render();

async function render() {
  const token = ++renderToken;
  cleanup();
  cleanup = () => {};
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  const pathname = location.pathname;
  const route = routeFromPath(pathname === base || pathname.startsWith(base + '/') ? pathname.slice(base.length) || '/' : pathname);
  const pageTitle = route.id === 'favicon' ? 'Favicon 產生器'
    : route.id === 'lab' ? '壓縮技術驗證'
      : route.title;
  document.title = `${pageTitle} | PicMogu`;
  app.replaceChildren();
  if (route.id === 'lab') {
    const { mountCompressionLab } = await import('./pages/compression-lab.js');
    if (token !== renderToken) return;
    cleanup = mountCompressionLab(app) ?? (() => {});
    return;
  }
  const { mountShell } = await import('./pages/shell.js');
  if (token !== renderToken) return;
  cleanup = mountShell(app, route) ?? (() => {});
  if (route.id !== 'compress' && route.id !== 'resize' && route.id !== 'expand' && route.id !== 'favicon') return;
  const shellCleanup = cleanup;
  const imported = route.id === 'compress'
    ? await import('./pages/compress.js')
    : route.id === 'expand'
      ? await import('./pages/expand.js')
      : route.id === 'favicon'
        ? await import('./pages/favicon.js')
        : await import('./pages/resize.js');
  if (token !== renderToken) return;
  const workspace = app.querySelector('[data-workspace]');
  if (!workspace) return;
  const pageCleanup = (
    route.id === 'compress'
      ? imported.mountCompress(workspace)
      : route.id === 'expand'
        ? imported.mountExpand(workspace)
        : route.id === 'favicon'
          ? imported.mountFavicon(workspace)
          : imported.mountResize(workspace)
  ) ?? (() => {});
  cleanup = () => {
    pageCleanup();
    shellCleanup();
  };
}
