export const compressionDecisions = {
  jpeg: {
    state: 'provisional',
    profileId: 'jpg-q80',
    label: 'MozJPEG 品質 80',
    note: '依目前試過的 JPG 暫定。尚未推廣成所有 JPEG 的自動參數。',
  },
  png: {
    state: 'pending',
    label: 'PNG 的 OxiPNG 與色彩量化參數尚未決定',
  },
  webp: {
    state: 'pending',
    label: 'WebP 自動參數尚未決定',
  },
  tinypng: {
    state: 'pending',
    label: 'TinyPNG 肉眼對照尚未完成',
  },
  license: {
    state: 'pending',
    label: 'libimagequant 授權尚未決定',
  },
};

export function decisionSummary() {
  const pending = [
    compressionDecisions.png.label,
    compressionDecisions.webp.label,
    compressionDecisions.tinypng.label,
    compressionDecisions.license.label,
  ];
  return `JPEG 暫定候選：${compressionDecisions.jpeg.label}。${compressionDecisions.jpeg.note}${pending.join('。')}。`;
}
