export function cloneImageData(imageData) {
  const data = new Uint8ClampedArray(imageData.data);
  return new ImageData(data, imageData.width, imageData.height);
}

export function inspectPixels(imageData) {
  const { data, width, height } = imageData;
  let transparent = 0;
  let partial = 0;
  let opaque = 0;
  for (let index = 3; index < data.length; index += 4) {
    const alpha = data[index];
    if (alpha === 0) transparent += 1;
    else if (alpha === 255) opaque += 1;
    else partial += 1;
  }
  return {
    width,
    height,
    transparent,
    partial,
    opaque,
    hasTransparency: transparent + partial > 0,
  };
}

export function comparePixels(source, result) {
  if (source.width !== result.width || source.height !== result.height) {
    return { sameSize: false };
  }

  const left = source.data;
  const right = result.data;
  let anyDiff = 0;
  let alphaDiff = 0;
  let visibleDiff = 0;
  let hiddenRgbDiff = 0;
  let maxDelta = 0;
  const threshold = 8;

  for (let index = 0; index < left.length; index += 4) {
    const red = Math.abs(left[index] - right[index]);
    const green = Math.abs(left[index + 1] - right[index + 1]);
    const blue = Math.abs(left[index + 2] - right[index + 2]);
    const alpha = Math.abs(left[index + 3] - right[index + 3]);
    const rgb = Math.max(red, green, blue);
    const delta = Math.max(rgb, alpha);
    if (delta > maxDelta) maxDelta = delta;
    if (delta !== 0) anyDiff += 1;
    if (alpha !== 0) alphaDiff += 1;
    if (left[index + 3] === 0 && rgb !== 0) hiddenRgbDiff += 1;
    if (left[index + 3] > 0 && delta >= threshold) visibleDiff += 1;
  }

  return {
    sameSize: true,
    pixels: source.width * source.height,
    anyDiff,
    alphaDiff,
    visibleDiff,
    hiddenRgbDiff,
    maxDelta,
    threshold,
  };
}

export function rgbaBuffer(imageData) {
  const exactLength = imageData.width * imageData.height * 4;
  const copy = new Uint8Array(exactLength);
  copy.set(imageData.data.subarray(0, exactLength));
  return copy.buffer;
}
