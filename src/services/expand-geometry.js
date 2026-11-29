import { MAX_PIXELS } from '../compression/limits.js';
import { placeRect, positiveInt, resolveBackground } from './geometry.js';

export function planExpand(imageWidth, imageHeight, placement, settings, formatId) {
  const canvas = resolveCanvas(imageWidth, imageHeight, settings);
  if (!canvas.ok) return canvas;
  if (imageWidth > canvas.width || imageHeight > canvas.height) {
    return fail(
      'smaller',
      `畫布 ${canvas.width}×${canvas.height} 小於原圖 ${imageWidth}×${imageHeight}，不會縮小或裁切。`,
      canvas,
    );
  }
  if (canvas.width * canvas.height > MAX_PIXELS) {
    return fail(
      'limit',
      `畫布 ${canvas.width}×${canvas.height} 超過 ${MAX_PIXELS.toLocaleString('zh-Hant')} 像素，請縮小尺寸。`,
      canvas,
    );
  }
  const background = resolveBackground(settings, formatId);
  const point = placedPoint(canvas, imageWidth, imageHeight, placement, settings);
  const notes = [];
  if (background.becauseJpeg) notes.push('jpg-white');
  return {
    ok: true,
    reason: 'ok',
    message: '',
    width: canvas.width,
    height: canvas.height,
    background,
    notes,
    placement: point,
    draw: {
      sx: 0,
      sy: 0,
      sw: imageWidth,
      sh: imageHeight,
      dx: point.x,
      dy: point.y,
      dw: imageWidth,
      dh: imageHeight,
    },
  };
}

function resolveCanvas(imageWidth, imageHeight, settings) {
  if (settings.method === 'size') {
    const width = positiveInt(settings.width);
    const height = positiveInt(settings.height);
    if (!width || !height) return fail('unset', '請輸入畫布寬度與高度。', { width, height });
    return { ok: true, width, height };
  }
  if (settings.method === 'percent') {
    const percent = Number(settings.percent);
    if (!Number.isFinite(percent) || percent < 0) return fail('unset', '請輸入 0 以上的擴展百分比。', {});
    const factor = (100 + percent) / 100;
    return {
      ok: true,
      width: Math.max(imageWidth, Math.round(imageWidth * factor)),
      height: Math.max(imageHeight, Math.round(imageHeight * factor)),
    };
  }
  if (settings.method === 'padding') {
    const top = positiveInt(settings.padTop);
    const right = positiveInt(settings.padRight);
    const bottom = positiveInt(settings.padBottom);
    const left = positiveInt(settings.padLeft);
    return { ok: true, width: imageWidth + left + right, height: imageHeight + top + bottom };
  }
  if (settings.ratio === 'original') return { ok: true, width: imageWidth, height: imageHeight };
  const aspect = ratioAspect(settings, imageWidth, imageHeight);
  if (!aspect) return fail('unset', '請輸入自訂比例。', {});
  return { ok: true, ...containCanvas(imageWidth, imageHeight, aspect) };
}

function containCanvas(imageWidth, imageHeight, aspect) {
  const widthFromHeight = Math.ceil(imageHeight * aspect - 1e-9);
  const heightFromWidth = Math.ceil(imageWidth / aspect - 1e-9);
  if (widthFromHeight >= imageWidth) return { width: widthFromHeight, height: imageHeight };
  return { width: imageWidth, height: Math.max(imageHeight, heightFromWidth) };
}

function ratioAspect(settings, imageWidth, imageHeight) {
  if (settings.ratio === 'original') return imageWidth / imageHeight;
  if (settings.ratio === 'custom') {
    const width = positiveInt(settings.customW);
    const height = positiveInt(settings.customH);
    if (!width || !height) return null;
    return width / height;
  }
  const [wide, tall] = `${settings.ratio}`.split(':').map(Number);
  if (!wide || !tall) return null;
  return wide / tall;
}

function placedPoint(canvas, imageWidth, imageHeight, placement, settings) {
  if (placement?.moved) {
    return {
      x: clampAxis(placement.x, canvas.width - imageWidth),
      y: clampAxis(placement.y, canvas.height - imageHeight),
    };
  }
  if (settings.method === 'padding') {
    return { x: positiveInt(settings.padLeft), y: positiveInt(settings.padTop) };
  }
  return placeRect(canvas.width, canvas.height, imageWidth, imageHeight, settings.position);
}

function clampAxis(value, max) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) return 0;
  return Math.min(Math.max(0, number), Math.max(0, max));
}

function fail(reason, message, canvas) {
  return {
    ok: false,
    reason,
    message,
    width: canvas.width || 0,
    height: canvas.height || 0,
    background: null,
    notes: [],
    placement: null,
    draw: null,
  };
}
