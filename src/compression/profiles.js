const gplNote = '上游 libimagequant 為 GPL-3.0-or-later 或商業授權。此階段只拿來比較，尚未決定採用。';

const jpegProfiles = [
  {
    id: 'jpg-q80',
    title: 'MozJPEG 品質 80',
    summary: '漸進式。色度抽樣交給 MozJPEG 依品質自動決定。',
    lossy: true,
    kind: 'jpeg',
    options: { quality: 80 },
  },
  {
    id: 'jpg-q75',
    title: 'MozJPEG 品質 75',
    summary: '套件預設品質，漸進式，自動色度抽樣。',
    lossy: true,
    kind: 'jpeg',
    options: { quality: 75 },
  },
  {
    id: 'jpg-q75-444',
    title: 'MozJPEG 品質 75 · 4:4:4',
    summary: '關閉自動抽樣，亮度取樣設為 1（4:4:4）。文字與 UI 截圖優先看這組。',
    lossy: true,
    kind: 'jpeg',
    options: {
      quality: 75,
      auto_subsample: false,
      chroma_subsample: 1,
    },
  },
];

const webpProfiles = [
  {
    id: 'webp-q80-sharp',
    title: 'WebP 品質 80 · 高努力',
    summary: 'method 6、sharp YUV、透明品質 100，並保留全透明像素的顏色。',
    lossy: true,
    kind: 'webp',
    options: {
      quality: 80,
      method: 6,
      use_sharp_yuv: 1,
      alpha_quality: 100,
      exact: 1,
      lossless: 0,
      near_lossless: 100,
    },
  },
  {
    id: 'webp-q75',
    title: 'WebP 品質 75',
    summary: '接近套件預設，透明品質 100，並保留全透明像素的顏色。',
    lossy: true,
    kind: 'webp',
    options: {
      quality: 75,
      method: 4,
      alpha_quality: 100,
      exact: 1,
      lossless: 0,
    },
  },
  {
    id: 'webp-near60',
    title: 'WebP 近無損 60',
    summary: '無損模式搭配 near_lossless 60。文字、平坦色與 UI 優先看這組。',
    lossy: true,
    kind: 'webp',
    options: {
      lossless: 1,
      near_lossless: 60,
      quality: 100,
      method: 6,
      alpha_quality: 100,
      exact: 1,
    },
  },
];

const pngProfiles = [
  {
    id: 'png-oxipng',
    title: 'OxiPNG 無損 · level 3',
    summary: '直接最佳化原檔，不重新取樣色彩，也不改透明像素。',
    lossy: false,
    kind: 'oxipng',
    options: { level: 3, interlace: false, optimiseAlpha: false },
  },
  {
    id: 'png-oxipng-alpha',
    title: 'OxiPNG 無損 · 整理透明色',
    summary: 'optimiseAlpha 可能改寫全透明像素的 RGB。半透明邊緣要用透明 Logo 看過。',
    lossy: false,
    kind: 'oxipng',
    options: { level: 3, interlace: false, optimiseAlpha: true },
  },
  {
    id: 'png-upng-256',
    title: 'UPNG.js 256 色',
    summary: '色彩量化後，再以 OxiPNG level 2 做無損壓縮。視覺上不是無損。',
    lossy: true,
    kind: 'upng',
    colors: 256,
    oxipngLevel: 2,
  },
  {
    id: 'png-liq-dither',
    title: 'libimagequant 256 色 · 抖動',
    summary: '最多 256 色、抖動 1、速度 1、品質目標 90，再以 OxiPNG level 2 壓縮。照片與漸層優先看這組。',
    lossy: true,
    kind: 'imagequant',
    licenseNote: gplNote,
    oxipngLevel: 2,
    quant: {
      maxColors: 256,
      speed: 1,
      dithering: 1,
      quality: { min: 0, target: 90 },
      metadata: 'none',
    },
  },
  {
    id: 'png-liq-flat',
    title: 'libimagequant 256 色 · 不抖動',
    summary: '參數與抖動組相同，但抖動為 0。Logo、圖示與 UI 優先看這組。',
    lossy: true,
    kind: 'imagequant',
    licenseNote: gplNote,
    oxipngLevel: 2,
    quant: {
      maxColors: 256,
      speed: 1,
      dithering: 0,
      quality: { min: 0, target: 90 },
      metadata: 'none',
    },
  },
];

const profilesByFormat = {
  jpeg: jpegProfiles,
  png: pngProfiles,
  webp: webpProfiles,
};

const automaticIds = {
  jpeg: 'jpg-q80',
  png: 'png-oxipng',
  webp: 'webp-q80-sharp',
};

export function profilesFor(formatId) {
  return profilesByFormat[formatId] ?? [];
}

export function automaticProfile(formatId) {
  const id = automaticIds[formatId];
  if (!id) return null;
  return profilesFor(formatId).find((profile) => profile.id === id) ?? null;
}

export function profileView(profile) {
  return {
    id: profile.id,
    title: profile.title,
    summary: profile.summary,
    lossy: profile.lossy,
    licenseNote: profile.licenseNote ?? '',
  };
}
