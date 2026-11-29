import { cloneImageData, rgbaBuffer } from './pixels.js';

let jpegEncoderPromise;
let jpegDecoderPromise;
let webpEncoderPromise;
let webpDecoderPromise;
let oxipngPromise;

function copyEncoded(view) {
  if (!view || view.byteLength === 0) {
    throw new Error('編碼沒有產出資料');
  }
  const bytes = new Uint8Array(view.byteLength);
  bytes.set(view);
  return bytes.buffer;
}

function jpegEncoder() {
  if (!jpegEncoderPromise) {
    jpegEncoderPromise = (async () => {
      const [{ initEmscriptenModule }, encoderModule, meta] = await Promise.all([
        import('@jsquash/jpeg/utils.js'),
        import('@jsquash/jpeg/codec/enc/mozjpeg_enc.js'),
        import('@jsquash/jpeg/meta.js'),
      ]);
      return {
        module: await initEmscriptenModule(encoderModule.default),
        defaults: meta.defaultOptions,
      };
    })();
  }
  return jpegEncoderPromise;
}

function jpegDecoder() {
  if (!jpegDecoderPromise) {
    jpegDecoderPromise = (async () => {
      const [{ initEmscriptenModule }, decoderModule] = await Promise.all([
        import('@jsquash/jpeg/utils.js'),
        import('@jsquash/jpeg/codec/dec/mozjpeg_dec.js'),
      ]);
      return initEmscriptenModule(decoderModule.default);
    })();
  }
  return jpegDecoderPromise;
}

function webpEncoder() {
  if (!webpEncoderPromise) {
    webpEncoderPromise = (async () => {
      const [{ simd }, { initEmscriptenModule }, meta] = await Promise.all([
        import('wasm-feature-detect'),
        import('@jsquash/webp/utils.js'),
        import('@jsquash/webp/meta.js'),
      ]);
      const encoderModule = (await simd())
        ? await import('@jsquash/webp/codec/enc/webp_enc_simd.js')
        : await import('@jsquash/webp/codec/enc/webp_enc.js');
      return {
        module: await initEmscriptenModule(encoderModule.default),
        defaults: meta.defaultOptions,
      };
    })();
  }
  return webpEncoderPromise;
}

function webpDecoder() {
  if (!webpDecoderPromise) {
    webpDecoderPromise = (async () => {
      const [{ initEmscriptenModule }, decoderModule] = await Promise.all([
        import('@jsquash/webp/utils.js'),
        import('@jsquash/webp/codec/dec/webp_dec.js'),
      ]);
      return initEmscriptenModule(decoderModule.default);
    })();
  }
  return webpDecoderPromise;
}

function loadOxipng() {
  if (!oxipngPromise) {
    oxipngPromise = import('@jsquash/oxipng/codec/pkg/squoosh_oxipng.js').then(async (oxipng) => {
      await oxipng.default();
      return oxipng;
    });
  }
  return oxipngPromise;
}

export async function decodeImage(formatId, buffer) {
  if (formatId === 'jpeg') {
    const decoder = await jpegDecoder();
    // true 會依 EXIF 方向把像素轉正，與瀏覽器預覽同一方向。
    const imageData = decoder.decode(buffer, true);
    if (!imageData) throw new Error('無法解碼 JPEG');
    return cloneImageData(imageData);
  }

  if (formatId === 'png') {
    const { decode } = await import('@jsquash/png');
    const imageData = await decode(buffer);
    if (!imageData) throw new Error('無法解碼 PNG');
    return cloneImageData(imageData);
  }

  if (formatId === 'webp') {
    const decoder = await webpDecoder();
    const imageData = decoder.decode(buffer);
    if (!imageData) throw new Error('無法解碼 WebP');
    return cloneImageData(imageData);
  }

  throw new Error('不支援的格式');
}

export async function encodeJpeg(imageData, options) {
  const encoder = await jpegEncoder();
  const view = encoder.module.encode(imageData.data, imageData.width, imageData.height, {
    ...encoder.defaults,
    ...options,
  });
  return copyEncoded(view);
}

export async function encodeWebp(imageData, options) {
  const encoder = await webpEncoder();
  const view = encoder.module.encode(imageData.data, imageData.width, imageData.height, {
    ...encoder.defaults,
    ...options,
  });
  if (!view) throw new Error('WebP 編碼失敗');
  return copyEncoded(view);
}

export async function optimisePng(data, options) {
  const oxipng = await loadOxipng();
  const level = options.level ?? 2;
  const interlace = options.interlace ?? false;
  const optimiseAlpha = options.optimiseAlpha ?? false;
  const view =
    data instanceof ImageData
      ? oxipng.optimise_raw(data.data, data.width, data.height, level, interlace, optimiseAlpha)
      : oxipng.optimise(new Uint8Array(data), level, interlace, optimiseAlpha);
  return copyEncoded(view);
}

export async function encodeUpng(imageData, colors) {
  const upngModule = await import('upng-js');
  const UPNG = typeof upngModule.encode === 'function' ? upngModule : upngModule.default;
  const png = UPNG.encode([rgbaBuffer(imageData)], imageData.width, imageData.height, colors);
  if (!png || png.byteLength === 0) throw new Error('UPNG.js 沒有產出資料');
  return png.slice(0);
}
