import { encodeSmartImage } from '../compression/encode-output.js';

self.onmessage = (event) => {
  const { id, formatId, width, height, pixels } = event.data ?? {};
  const imageData = new ImageData(new Uint8ClampedArray(pixels), width, height);
  encodeSmartImage(imageData, formatId)
    .then((result) => {
      const copy = result.bytes.slice();
      self.postMessage({ id, ok: true, mime: result.mime, buffer: copy.buffer }, [copy.buffer]);
    })
    .catch((error) => {
      self.postMessage({ id, ok: false, message: error instanceof Error ? error.message : '壓縮失敗' });
    });
};
