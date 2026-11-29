import { decodeImage, encodeUpng, optimisePng } from './codecs.js';

export async function compressPng(source, original = null) {
  const input = original ? new Uint8Array(original) : null;
  const indexed = input && input[25] === 3;
  if (!indexed && source.width * source.height <= 4_000_000) {
    try {
      const candidate = new Uint8Array(await encodeUpng(source, 256));
      if (!input || candidate.length < input.length * 0.9) {
        const decoded = await decodeImage('png', candidate.slice().buffer);
        if (similarPixels(source, decoded)) {
          if (input) return candidate;
          const lossless = new Uint8Array(await optimisePng(source, { level: 1 }));
          return candidate.length < lossless.length ? candidate : lossless;
        }
      }
    } catch {
      // Fall back to lossless encoding if the palette candidate cannot be produced.
    }
  }
  const lossless = new Uint8Array(await optimisePng(original ?? source, { level: 1 }));
  return input && input.length <= lossless.length ? input : lossless;
}

function similarPixels(source, candidate) {
  if (source.width !== candidate.width || source.height !== candidate.height) return false;

  const original = source.data;
  const result = candidate.data;
  let visible = 0;
  let edgeOutliers = 0;
  let squaredError = 0;

  // Measure the actual change on light and dark backgrounds. Fully transparent
  // pixels must stay transparent, while a small number of edge pixels may shift.
  for (let i = 0; i < original.length; i += 4) {
    const alpha = original[i + 3];
    const outputAlpha = result[i + 3];
    if (alpha === 0) {
      if (outputAlpha !== 0) return false;
      continue;
    }

    visible += 1;
    const alphaDelta = alpha - outputAlpha;
    if (Math.abs(alphaDelta) > 64 || (alpha === 255 && alphaDelta > 8)) return false;

    let pixelError = 0;
    for (let channel = 0; channel < 3; channel += 1) {
      const darkDelta = (original[i + channel] * alpha - result[i + channel] * outputAlpha) / 255;
      const lightDelta = darkDelta - alphaDelta;
      pixelError = Math.max(pixelError, Math.abs(darkDelta), Math.abs(lightDelta));
      squaredError += darkDelta ** 2 + lightDelta ** 2;
    }
    if (pixelError > 72) return false;
    if (pixelError > 24) edgeOutliers += 1;
  }

  return edgeOutliers <= visible * 0.002 && squaredError <= visible * 6 * 16;
}
