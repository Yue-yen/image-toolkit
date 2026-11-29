const messages = {
  resize: '今天想處理什麼圖片？',
  expand: '幫圖片多留一點空間吧！',
  compress: '讓圖片變得更輕巧！',
  favicon: '一起做個小小的網站圖示吧！',
};

const artwork = new Map();

export function imageDrop(tool) {
  const drop = document.createElement('label');
  drop.className = 'drop image-drop';

  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = tool !== 'favicon';
  input.accept = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';
  input.setAttribute('aria-label', '選擇圖片');

  const empty = document.createElement('span');
  empty.className = 'drop-empty mascot-motion';

  const art = document.createElement('span');
  art.className = 'drop-mascot';
  art.dataset.mascot = tool;
  art.setAttribute('aria-hidden', 'true');
  loadMascot(tool, art);

  const message = document.createElement('strong');
  message.className = 'drop-message';
  message.textContent = messages[tool];
  empty.append(art, message);

  const hint = document.createElement('span');
  hint.className = 'drop-hint';
  hint.textContent = tool === 'compress' ? '拖曳或貼上圖片，載入後自動壓縮' : '拖曳或貼上圖片';
  const choose = document.createElement('span');
  choose.className = 'button drop-choose';
  choose.textContent = '選擇圖片';
  choose.setAttribute('aria-hidden', 'true');
  const formats = document.createElement('span');
  formats.className = 'file-meta';
  formats.textContent = `${input.multiple ? '可一次選多張 · ' : ''}JPG、PNG、WebP`;
  drop.append(input, empty, hint, choose, formats);
  return { drop, input, empty };
}

async function loadMascot(tool, target) {
  if (!artwork.has(tool)) {
    artwork.set(tool, fetch(`${import.meta.env.BASE_URL}images/mascots/${tool}.svg`).then(async (response) => {
      if (!response.ok) throw new Error('無法載入吉祥物');
      const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
      if (svg.localName !== 'svg') throw new Error('吉祥物格式錯誤');
      return svg;
    }));
  }
  try {
    target.append(document.importNode(await artwork.get(tool), true));
  } catch {
    artwork.delete(tool);
    target.hidden = true;
  }
}
