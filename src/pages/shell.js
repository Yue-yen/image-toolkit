import { toolList } from '../router.js';

export function mountShell(root, route) {
  root.replaceChildren(render(route));
  return () => {};
}

function render(route) {
  const shell = document.createElement('div');
  shell.className = 'shell';
  const footer = document.createElement('footer');
  footer.className = 'site-footer';
  const copyright = document.createElement('small');
  copyright.textContent = '© 2026 yen-wen';
  footer.append(copyright);
  shell.append(renderHeader(route), renderMain(route), footer);
  return shell;
}

function renderHeader(route) {
  const header = document.createElement('header');
  header.className = 'site-header';
  const brand = document.createElement('a');
  brand.className = 'brand';
  brand.href = import.meta.env.BASE_URL;
  brand.dataset.nav = '';
  const mark = document.createElement('img');
  mark.src = `${import.meta.env.BASE_URL}images/brand/logo.svg`;
  mark.width = mark.height = 32;
  mark.alt = '';
  const wordmark = document.createElement('span');
  wordmark.className = 'brand-wordmark';
  wordmark.textContent = 'Image Toolkit';
  brand.append(mark, wordmark);
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', '工具');
  nav.className = 'nav';
  for (const tool of toolList) {
    const link = document.createElement('a');
    link.href = `${import.meta.env.BASE_URL}${tool.path.slice(1)}`;
    link.dataset.nav = '';
    link.textContent = tool.title;
    if (route.id === tool.id) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  header.append(brand, nav);
  return header;
}

function renderMain(route) {
  const main = document.createElement('main');
  main.className = 'tool';
  const title = document.createElement('h1');
  title.textContent = route.title;

  if (route.id === 'missing') {
    main.append(title);
    const summary = document.createElement('p');
    summary.textContent = route.summary;
    main.append(summary);
    return main;
  }

  const showIntro = !route.upload;
  if (!showIntro) main.setAttribute('aria-label', route.title);
  else main.append(title);

  if (showIntro) {
    const summary = document.createElement('p');
    summary.className = 'lede';
    summary.textContent = route.summary;
    main.append(summary);
  }

  if (route.upload) {
    const workspace = document.createElement('section');
    workspace.className = 'panel';
    workspace.dataset.workspace = '';
    main.append(workspace);
  }
  return main;
}
