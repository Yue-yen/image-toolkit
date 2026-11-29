const ANCHORS = {
  'top-left': [0, 0],
  top: [0.5, 0],
  'top-right': [1, 0],
  left: [0, 0.5],
  center: [0.5, 0.5],
  right: [1, 0.5],
  'bottom-left': [0, 1],
  bottom: [0.5, 1],
  'bottom-right': [1, 1],
};

export function positiveInt(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return 0;
  return Math.round(number);
}

export function placeRect(frameWidth, frameHeight, rectWidth, rectHeight, position) {
  const [ax, ay] = ANCHORS[position] ?? ANCHORS.center;
  const x = Math.round((frameWidth - rectWidth) * ax);
  const y = Math.round((frameHeight - rectHeight) * ay);
  return {
    x: Math.min(Math.max(0, x), Math.max(0, frameWidth - rectWidth)),
    y: Math.min(Math.max(0, y), Math.max(0, frameHeight - rectHeight)),
  };
}

export function clampCrop(crop, width, height) {
  const rectWidth = Math.max(1, Math.min(Math.round(crop.width), width));
  const rectHeight = Math.max(1, Math.min(Math.round(crop.height), height));
  const placed = {
    x: Math.round(crop.x),
    y: Math.round(crop.y),
  };
  return {
    x: Math.min(Math.max(0, placed.x), Math.max(0, width - rectWidth)),
    y: Math.min(Math.max(0, placed.y), Math.max(0, height - rectHeight)),
    width: rectWidth,
    height: rectHeight,
  };
}

export function defaultCrop(width, height, aspect, position, fixed) {
  let rectWidth = width;
  let rectHeight = height;
  let clampedFixed = false;
  if (fixed) {
    rectWidth = Math.max(1, Math.min(fixed.width, width));
    rectHeight = Math.max(1, Math.min(fixed.height, height));
    clampedFixed = fixed.width > width || fixed.height > height;
  } else if (aspect) {
    if (width / height > aspect) {
      rectHeight = height;
      rectWidth = Math.max(1, Math.min(width, Math.round(rectHeight * aspect)));
    } else {
      rectWidth = width;
      rectHeight = Math.max(1, Math.min(height, Math.round(rectWidth / aspect)));
    }
  }
  return {
    ...placeRect(width, height, rectWidth, rectHeight, position),
    width: rectWidth,
    height: rectHeight,
    clampedFixed,
  };
}

export function rotateCrop(crop, height) {
  return {
    x: height - (crop.y + crop.height),
    y: crop.x,
    width: crop.height,
    height: crop.width,
  };
}

export function flipCrop(crop, width, height, axis) {
  if (axis === 'x') return { ...crop, x: width - (crop.x + crop.width) };
  return { ...crop, y: height - (crop.y + crop.height) };
}

export function cropAspect(settings, width, height) {
  if (fixedBox(settings)) return fixedBox(settings).width / fixedBox(settings).height;
  if (settings.ratio === 'free') return null;
  if (settings.ratio === 'original') return width / height;
  if (settings.ratio === 'custom') {
    return (positiveInt(settings.customW) || 1) / (positiveInt(settings.customH) || 1);
  }
  const [wide, tall] = `${settings.ratio}`.split(':').map(Number);
  if (!wide || !tall) return null;
  return wide / tall;
}

export function fixedBox(settings) {
  if (!settings.fixed) return null;
  const width = positiveInt(settings.fixedWidth);
  const height = positiveInt(settings.fixedHeight);
  if (!width || !height) return null;
  return { width, height };
}

export function computeOutput(sourceWidth, sourceHeight, settings) {
  const mode = settings.mode === 'fit' ? 'original' : settings.sizeMode;
  if (mode === 'width') return scaleToWidth(sourceWidth, sourceHeight, positiveInt(settings.width), settings.allowUpscale);
  if (mode === 'height') return scaleToHeight(sourceWidth, sourceHeight, positiveInt(settings.height), settings.allowUpscale);
  if (mode === 'max') return scaleToMax(sourceWidth, sourceHeight, positiveInt(settings.width), positiveInt(settings.height));
  if (mode === 'percent') return scaleByPercent(sourceWidth, sourceHeight, Number(settings.percent), settings.allowUpscale);
  return { width: sourceWidth, height: sourceHeight, clamped: false };
}

export function computeFit(imageWidth, imageHeight, settings, position, custom) {
  const requestedW = positiveInt(settings.width);
  const requestedH = positiveInt(settings.height);
  const canvasW = settings.sizeMode === 'canvas' && requestedW ? requestedW : imageWidth;
  const canvasH = settings.sizeMode === 'canvas' && requestedH ? requestedH : imageHeight;
  const scale = Math.min(canvasW / imageWidth, canvasH / imageHeight);
  const used = settings.allowUpscale ? scale : Math.min(scale, 1);
  let dw = Math.max(1, Math.round(imageWidth * used));
  let dh = Math.max(1, Math.round(imageHeight * used));
  if (dw > canvasW) dw = canvasW;
  if (dh > canvasH) dh = canvasH;
  const placed = custom
    ? {
        x: Math.min(Math.max(0, Math.round(custom.x)), Math.max(0, canvasW - dw)),
        y: Math.min(Math.max(0, Math.round(custom.y)), Math.max(0, canvasH - dh)),
      }
    : placeRect(canvasW, canvasH, dw, dh, position);
  return { canvasW, canvasH, dw, dh, ...placed };
}

export function resolveFormat(sourceId, choice) {
  const id = !choice || choice === 'original' ? sourceId : choice;
  if (id === 'jpeg') return { id, mime: 'image/jpeg', ext: 'jpg' };
  if (id === 'webp') return { id, mime: 'image/webp', ext: 'webp' };
  return { id: 'png', mime: 'image/png', ext: 'png' };
}

export function outputFilename(name, extension, suffix) {
  const clean = `${name || 'image'}`.trim() || 'image';
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  return `${base}${`${suffix ?? ''}`.trim()}.${extension}`;
}

export function resolveBackground(settings, formatId) {
  const explicit = explicitColor(settings);
  if (formatId === 'jpeg') {
    return {
      color: settings.background === 'transparent' || settings.background === 'auto' || !explicit ? '#ffffff' : explicit,
      becauseJpeg: settings.background === 'transparent',
    };
  }
  if (!explicit) return { color: null, becauseJpeg: false };
  return { color: explicit, becauseJpeg: false };
}

export function planFrame(sourceWidth, sourceHeight, edit, settings, formatId) {
  const background = resolveBackground(settings, formatId);
  const notes = [];
  if (background.becauseJpeg) notes.push('jpg-white');
  if (settings.mode === 'fit') {
    const fit = computeFit(sourceWidth, sourceHeight, settings, settings.position, edit.fit);
    return {
      width: fit.canvasW,
      height: fit.canvasH,
      background,
      notes,
      crop: null,
      fit,
      draw: { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight, dx: fit.x, dy: fit.y, dw: fit.dw, dh: fit.dh },
    };
  }

  const fixed = fixedBox(settings);
  if (settings.mode === 'fill' && fixed && (fixed.width > sourceWidth || fixed.height > sourceHeight)) notes.push('fixed');
  const aspect = settings.mode === 'fill' ? cropAspect(settings, sourceWidth, sourceHeight) : null;
  const crop = clampCrop(
    settings.mode === 'fill'
      ? (edit.crop ?? defaultCrop(sourceWidth, sourceHeight, fixed ? null : aspect, settings.position, fixed))
      : { x: 0, y: 0, width: sourceWidth, height: sourceHeight },
    sourceWidth,
    sourceHeight,
  );
  const output = computeOutput(crop.width, crop.height, settings);
  if (output.clamped) notes.push('upscale');
  return {
    width: output.width,
    height: output.height,
    background,
    notes,
    crop,
    fit: null,
    draw: {
      sx: crop.x,
      sy: crop.y,
      sw: crop.width,
      sh: crop.height,
      dx: 0,
      dy: 0,
      dw: output.width,
      dh: output.height,
    },
  };
}

function scaleToWidth(sourceWidth, sourceHeight, requested, allowUpscale) {
  if (!requested) return { width: sourceWidth, height: sourceHeight, clamped: false };
  if (!allowUpscale && requested > sourceWidth) return { width: sourceWidth, height: sourceHeight, clamped: true };
  return {
    width: requested,
    height: Math.max(1, Math.round((requested * sourceHeight) / sourceWidth)),
    clamped: false,
  };
}

function scaleToHeight(sourceWidth, sourceHeight, requested, allowUpscale) {
  if (!requested) return { width: sourceWidth, height: sourceHeight, clamped: false };
  if (!allowUpscale && requested > sourceHeight) return { width: sourceWidth, height: sourceHeight, clamped: true };
  return {
    width: Math.max(1, Math.round((requested * sourceWidth) / sourceHeight)),
    height: requested,
    clamped: false,
  };
}

function scaleToMax(sourceWidth, sourceHeight, maxWidth, maxHeight) {
  let scale = 1;
  if (maxWidth) scale = Math.min(scale, maxWidth / sourceWidth);
  if (maxHeight) scale = Math.min(scale, maxHeight / sourceHeight);
  scale = Math.min(scale, 1);
  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
    clamped: false,
  };
}

function scaleByPercent(sourceWidth, sourceHeight, percent, allowUpscale) {
  if (!Number.isFinite(percent) || percent <= 0 || percent === 100) {
    return { width: sourceWidth, height: sourceHeight, clamped: false };
  }
  if (!allowUpscale && percent > 100) return { width: sourceWidth, height: sourceHeight, clamped: true };
  return {
    width: Math.max(1, Math.round((sourceWidth * percent) / 100)),
    height: Math.max(1, Math.round((sourceHeight * percent) / 100)),
    clamped: false,
  };
}

function explicitColor(settings) {
  if (settings.background === 'white') return '#ffffff';
  if (settings.background === 'black') return '#000000';
  if (settings.background === 'custom') return normalizeColor(settings.backgroundColor);
  return null;
}

function normalizeColor(value) {
  return /^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#ffffff';
}
