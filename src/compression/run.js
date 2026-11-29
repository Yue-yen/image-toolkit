import { MAX_PIXELS } from './limits.js';
import { detectImageFormat } from './format.js';
import { comparePixels, inspectPixels } from './pixels.js';
import { profileView, profilesFor } from './profiles.js';
import { decodeImage, encodeJpeg, encodeUpng, encodeWebp, optimisePng } from './codecs.js';

export async function runJob({ buffer, jobId, post, requestQuantize, isCurrent }) {
  const format = detectImageFormat(buffer);
  if (!format) {
    post({
      type: 'rejected',
      jobId,
      message: '只接受 JPG、PNG、WebP。這個檔案的內容不是這三種格式。',
    });
    return;
  }
  if (format.animated) {
    post({
      type: 'rejected',
      jobId,
      message: '這是動畫圖。驗證頁只處理單張靜態圖。',
    });
    return;
  }

  let imageData;
  try {
    imageData = await decodeImage(format.id, buffer);
  } catch (error) {
    post({
      type: 'rejected',
      jobId,
      message: `無法解碼這個檔案，可能已損壞。${errorMessage(error)}`,
    });
    return;
  }
  if (!isCurrent()) return;

  const pixels = inspectPixels(imageData);
  if (pixels.width < 1 || pixels.height < 1) {
    post({ type: 'rejected', jobId, message: '解碼後的尺寸無效。' });
    return;
  }
  if (pixels.width * pixels.height > MAX_PIXELS) {
    post({
      type: 'rejected',
      jobId,
      message: `解碼後超過 ${MAX_PIXELS.toLocaleString('zh-Hant')} 像素。驗證頁先不處理，避免瀏覽器記憶體不足。這是暫時上限。`,
    });
    return;
  }

  const profiles = profilesFor(format.id);
  post({
    type: 'source',
    jobId,
    formatId: format.id,
    formatLabel: format.label,
    mime: format.mime,
    extension: format.extension,
    bitDepth: format.bitDepth ?? null,
    bytes: buffer.byteLength,
    ...pixels,
    profiles: profiles.map(profileView),
  });

  for (const profile of profiles) {
    if (!isCurrent()) return;
    post({ type: 'progress', jobId, profileId: profile.id, state: 'running' });
    await pause();
    if (!isCurrent()) return;

    try {
      const started = performance.now();
      const encoded = await encodeProfile(profile, {
        buffer,
        imageData,
        requestQuantize,
        isCurrent,
      });
      const encodeMs = performance.now() - started;
      if (!isCurrent()) return;

      const outputFormat = detectImageFormat(encoded.bytes);
      const notes = [...(encoded.notes ?? [])];
      let outputPixels = null;
      let diff = { sameSize: false };
      try {
        const decoded = await decodeImage(format.id, encoded.bytes);
        outputPixels = inspectPixels(decoded);
        diff = comparePixels(imageData, decoded);
      } catch (error) {
        notes.push(`結果檔無法再解碼：${error instanceof Error ? error.message : '解碼失敗'}`);
      }
      if (!outputFormat || outputFormat.id !== format.id) {
        notes.push('輸出檔頭與原格式不一致。');
      }
      if (encoded.bytes.byteLength >= buffer.byteLength) {
        notes.push('結果沒有比原檔小。正式壓縮流程會改保留原檔；此頁仍提供這次編碼，方便檢查畫質。');
      }
      if (format.bitDepth && format.bitDepth !== 8 && profile.kind !== 'oxipng') {
        notes.push('量化路徑先解成 8-bit RGBA。');
      }

      const copy = encoded.bytes.slice(0);
      post(
        {
          type: 'result',
          jobId,
          profileId: profile.id,
          ok: true,
          encodeMs,
          bytes: copy.byteLength,
          mime: format.mime,
          extension: format.extension,
          formatLabel: outputFormat?.label ?? format.label,
          width: outputPixels?.width ?? 0,
          height: outputPixels?.height ?? 0,
          hasTransparency: outputPixels?.hasTransparency ?? false,
          transparent: outputPixels?.transparent ?? 0,
          partial: outputPixels?.partial ?? 0,
          opaque: outputPixels?.opaque ?? 0,
          diff,
          notes,
          extra: encoded.extra ?? null,
          buffer: copy,
        },
        [copy],
      );
    } catch (error) {
      if (!isCurrent()) return;
      post({
        type: 'result',
        jobId,
        profileId: profile.id,
        ok: false,
        message: localizeError(error),
      });
    }
  }

  if (isCurrent()) post({ type: 'done', jobId });
}

async function encodeProfile(profile, context) {
  if (profile.kind === 'jpeg') {
    return { bytes: await encodeJpeg(context.imageData, profile.options) };
  }
  if (profile.kind === 'webp') {
    return { bytes: await encodeWebp(context.imageData, profile.options) };
  }
  if (profile.kind === 'oxipng') {
    return { bytes: await optimisePng(context.buffer.slice(0), profile.options) };
  }
  if (profile.kind === 'upng') {
    const quantized = await encodeUpng(context.imageData, profile.colors);
    return finishQuantizedPng(quantized, profile.oxipngLevel, 'UPNG.js');
  }
  if (profile.kind === 'imagequant') {
    const quantized = await context.requestQuantize(context.imageData, profile.quant);
    if (!context.isCurrent()) throw new Error('已取消');
    const finished = await finishQuantizedPng(quantized.png, profile.oxipngLevel, 'libimagequant');
    finished.extra = {
      paletteLength: quantized.paletteLength,
      quantizerQuality: quantized.quality,
    };
    return finished;
  }
  throw new Error('未知的候選設定');
}

async function finishQuantizedPng(pngBytes, level, sourceName) {
  try {
    const optimised = await optimisePng(pngBytes, {
      level,
      interlace: false,
      optimiseAlpha: false,
    });
    return {
      bytes: optimised,
      notes: [`${sourceName} 量化後，已再用 OxiPNG level ${level} 做無損壓縮。`],
    };
  } catch (error) {
    return {
      bytes: pngBytes.slice(0),
      notes: [`${sourceName} 量化完成，但 OxiPNG 後處理失敗：${errorMessage(error)}`],
    };
  }
}

function pause() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function errorMessage(error) {
  return error instanceof Error ? error.message : '編碼失敗';
}

function localizeError(error) {
  const message = errorMessage(error);
  if (message.includes('16777216')) {
    return '這張圖超過 libimagequant 的 16,777,216 像素上限，此候選無法量化。';
  }
  if (/timed out|timeout/i.test(message)) {
    return '色彩量化逾時。可改用較小的圖再試。';
  }
  return message;
}
