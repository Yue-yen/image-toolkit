import { compressPng } from './png-output.js';
import { MAX_PIXELS } from './limits.js';
import { detectImageFormat } from './format.js';
import { automaticProfile } from './profiles.js';
import { decodeImage, encodeJpeg, encodeWebp } from './codecs.js';

export async function compressBuffer(buffer) {
  const format = detectImageFormat(buffer);
  if (!format) throw new Error('不是 JPG、PNG 或 WebP。');
  if (format.animated) throw new Error('是動畫圖，目前只接受靜態圖。');

  const profile = automaticProfile(format.id);
  if (!profile) throw new Error('這個格式還沒有可套用的壓縮方式。');

  if (profile.kind === 'oxipng') {
    return finishPng(buffer, format);
  }
  if (profile.kind !== 'jpeg' && profile.kind !== 'webp') {
    throw new Error('這個壓縮方式尚未接到正式頁。');
  }

  const source = await decodeImage(format.id, buffer.slice(0));
  if (source.width < 1 || source.height < 1) throw new Error('解碼後的尺寸無效。');
  if (source.width * source.height > MAX_PIXELS) {
    throw new Error(`超過 ${MAX_PIXELS.toLocaleString('zh-Hant')} 像素。`);
  }

  const encoded =
    profile.kind === 'jpeg'
      ? await encodeJpeg(source, profile.options)
      : await encodeWebp(source, profile.options);
  const bytes = bytesOf(encoded);
  const output = await decodeImage(format.id, bytes.slice().buffer);
  if (output.width !== source.width || output.height !== source.height) {
    throw new Error('壓縮後尺寸與原圖不同。');
  }
  assertSameFormat(bytes, format.id);
  return {
    bytes,
    width: source.width,
    height: source.height,
    mime: format.mime,
    formatLabel: format.label,
  };
}

async function finishPng(buffer, format) {
  const source = await decodeImage('png', buffer.slice(0));
  if (source.width < 1 || source.height < 1) throw new Error('圖片尺寸無效。');
  if (source.width * source.height > MAX_PIXELS) {
    throw new Error(`超過 ${MAX_PIXELS.toLocaleString('zh-Hant')} 像素。`);
  }
  const bytes = await compressPng(source, buffer);
  assertSameFormat(bytes, format.id);
  return {
    bytes,
    width: source.width,
    height: source.height,
    mime: format.mime,
    formatLabel: format.label,
  };
}

function bytesOf(encoded) {
  const bytes = new Uint8Array(encoded);
  if (bytes.byteLength === 0) throw new Error('壓縮沒有產出資料。');
  return bytes;
}

function assertSameFormat(bytes, formatId) {
  const outputFormat = detectImageFormat(bytes);
  if (!outputFormat || outputFormat.id !== formatId) {
    throw new Error('壓縮結果的格式與原檔不同。');
  }
}
