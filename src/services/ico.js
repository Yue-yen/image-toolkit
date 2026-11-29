import { positiveInt } from './geometry.js';

const PNG_MAX = 1024;

export function resolveFaviconSize(settings) {
  const format = settings.format === 'ico' ? 'ico' : 'png';
  const size = settings.size === 'custom' ? positiveInt(settings.custom) : positiveInt(settings.size);
  if (!size) return { ok: false, size: 0, format, message: '請輸入正方形邊長。' };
  if (format === 'ico' && size > 256) return { ok: false, size, format, message: 'ICO 上限是 256 px。' };
  if (size > PNG_MAX) return { ok: false, size, format, message: '自訂邊長上限是 1024 px。' };
  return { ok: true, size, format, message: '' };
}

export function encodeIco(pngBytes, size) {
  const side = Math.round(Number(size));
  if (!Number.isInteger(side) || side < 1 || side > 256) throw new Error('ICO 上限是 256 px。');
  const bytes = pngBytes instanceof Uint8Array ? pngBytes : new Uint8Array(pngBytes);
  if (!isPng(bytes)) throw new Error('ICO 內容不是 PNG。');
  const file = new Uint8Array(22 + bytes.length);
  const view = new DataView(file.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, 1, true);
  file[6] = side === 256 ? 0 : side;
  file[7] = side === 256 ? 0 : side;
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, bytes.length, true);
  view.setUint32(18, 22, true);
  file.set(bytes, 22);
  return file;
}

function isPng(bytes) {
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}
