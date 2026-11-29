const defaults = () => ({
  size: '32',
  custom: 64,
  format: 'png',
});

const settings = defaults();
let current = null;
const listeners = new Set();

export function faviconSettings() {
  return settings;
}

export function resetFaviconSettings() {
  Object.assign(settings, defaults());
}

export function subscribeFavicon(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getFaviconImage() {
  return current;
}

export function setFaviconImage(image) {
  release();
  current = image ? { ...image, edit: emptyEdit() } : null;
  emit();
}

export function clearFaviconSession() {
  release();
  current = null;
  resetFaviconSettings();
  emit();
}

function emptyEdit() {
  return { bitmap: null, previewUrl: '', previewRevision: -1, revision: 0, crop: null };
}

function emit() {
  for (const listener of listeners) listener(current);
}

function release() {
  if (!current) return;
  URL.revokeObjectURL(current.url);
  current.edit?.bitmap?.close();
  if (current.edit?.previewUrl) URL.revokeObjectURL(current.edit.previewUrl);
}
