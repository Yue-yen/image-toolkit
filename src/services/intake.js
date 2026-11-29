import { detectImageFormat } from '../compression/format.js';
import { formatBytes } from '../compression/display.js';
import { MAX_FILE_BYTES, MAX_PIXELS } from '../compression/limits.js';

export async function readImageFiles(files) {
  const accepted = [];
  const rejected = [];
  for (const file of files) {
    const result = await readImageFile(file);
    if (result.ok) accepted.push(result.image);
    else rejected.push(result.message);
  }
  return { accepted, rejected };
}

async function readImageFile(file) {
  const name = file?.name || '未命名檔案';
  if (!file || file.size === 0) return { ok: false, message: `${name} 是空的。` };
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, message: `${name} 超過 ${formatBytes(MAX_FILE_BYTES)}。這是暫時上限。` };
  }

  const format = detectImageFormat(await file.arrayBuffer());
  if (!format) return { ok: false, message: `${name} 不是 JPG、PNG 或 WebP。` };
  if (format.animated) return { ok: false, message: `${name} 是動畫圖，目前只接受靜態圖。` };

  try {
    const bitmap = await createImageBitmap(file);
    const width = bitmap.width;
    const height = bitmap.height;
    bitmap.close();
    if (width * height > MAX_PIXELS) {
      return {
        ok: false,
        message: `${name} 超過 ${MAX_PIXELS.toLocaleString('zh-Hant')} 像素。這是暫時上限。`,
      };
    }
    return {
      ok: true,
      image: {
        id: crypto.randomUUID(),
        file,
        name,
        formatLabel: format.label,
        mime: format.mime,
        width,
        height,
        bytes: file.size,
        url: URL.createObjectURL(file),
      },
    };
  } catch {
    return { ok: false, message: `${name} 無法解碼，可能已損壞。` };
  }
}
