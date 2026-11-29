import { compressPng } from './png-output.js';
import { automaticProfile } from './profiles.js';
import { encodeJpeg, encodeWebp } from './codecs.js';

export async function encodeSmartImage(imageData, formatId) {
  const profile = automaticProfile(formatId);
  if (!profile) throw new Error('這個格式還沒有可套用的壓縮方式。');
  if (formatId === 'jpeg') return { bytes: new Uint8Array(await encodeJpeg(imageData, profile.options)), mime: 'image/jpeg' };
  if (formatId === 'webp') return { bytes: new Uint8Array(await encodeWebp(imageData, profile.options)), mime: 'image/webp' };
  return { bytes: await compressPng(imageData), mime: 'image/png' };
}
