const tools = {
  resize: {
    id: 'resize',
    path: '/resize',
    title: '裁切與轉檔',
    summary: '裁切、縮放、旋轉、翻轉與轉檔。單張或批次套用同一組輸出規則。',
    upload: true,
  },
  expand: {
    id: 'expand',
    path: '/expand',
    title: '畫布擴展',
    summary: '在圖片外側增加畫布。原圖不縮放、不裁切、不變形。',
    upload: true,
  },
  compress: {
    id: 'compress',
    path: '/compress',
    title: '圖片壓縮',
    summary: '上傳後自動壓縮，保留格式、尺寸與檔名。結果沒有變小時保留原檔。',
    upload: true,
  },
  favicon: {
    id: 'favicon',
    path: '/favicon',
    title: 'Favicon',
    summary: '單張圖裁成正方形，輸出 PNG 或單一尺寸 ICO。',
    upload: true,
  },
};

export const toolList = Object.values(tools);

export function routeFromPath(pathname) {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/resize') return { ...tools.resize, requestPath: path };
  if (tools[path.slice(1)]) return { ...tools[path.slice(1)], requestPath: path };
  if (path === '/dev/compression') return { id: 'lab', requestPath: path };
  return { id: 'missing', title: '沒有這個頁面', summary: '請從上方選擇工具。', requestPath: path };
}
