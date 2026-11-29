const JPEG = { id: 'jpeg', label: 'JPEG', mime: 'image/jpeg', extension: 'jpg' };
const PNG = { id: 'png', label: 'PNG', mime: 'image/png', extension: 'png' };
const WEBP = { id: 'webp', label: 'WebP', mime: 'image/webp', extension: 'webp' };

export function detectImageFormat(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ...JPEG, animated: false };
  }

  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return {
      ...PNG,
      animated: pngHasAnimation(bytes),
      bitDepth: bytes.length > 24 ? bytes[24] : null,
      colorType: bytes.length > 25 ? bytes[25] : null,
    };
  }

  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ...WEBP, animated: webpHasAnimation(bytes) };
  }

  return null;
}

function pngHasAnimation(bytes) {
  let offset = 8;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    if (type === 'acTL') return true;
    if (type === 'IDAT' || type === 'IEND') return false;
    const next = offset + 12 + length;
    if (next <= offset || next > bytes.length) return false;
    offset = next;
  }
  return false;
}

function webpHasAnimation(bytes) {
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const type = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3],
    );
    const size =
      bytes[offset + 4] |
      (bytes[offset + 5] << 8) |
      (bytes[offset + 6] << 16) |
      (bytes[offset + 7] << 24);
    if (type === 'ANIM') return true;
    if (type === 'VP8X' && offset + 8 < bytes.length) {
      return (bytes[offset + 8] & 0x02) !== 0;
    }
    const next = offset + 8 + size + (size % 2);
    if (next <= offset) return false;
    offset = next;
  }
  return false;
}
