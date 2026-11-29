const defaults = () => ({
  method: 'ratio',
  width: '',
  height: '',
  ratio: 'original',
  customW: 1,
  customH: 1,
  percent: 10,
  padTop: 0,
  padRight: 0,
  padBottom: 0,
  padLeft: 0,
  position: 'center',
  background: 'auto',
  backgroundColor: '#ffffff',
  format: '',
  compress: false,
  suffix: '',
});

const settings = defaults();
const edits = new Map();
let images = [];
let activeId = '';
const listeners = new Set();

export function expandSettings() {
  return settings;
}

export function resetExpandSettings() {
  Object.assign(settings, defaults());
}

export function subscribeExpand(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function listExpandImages() {
  return images;
}

export function addExpandImages(items) {
  images = [...images, ...items];
  emit();
}

export function removeExpandImage(id) {
  const image = images.find((item) => item.id === id);
  if (image) URL.revokeObjectURL(image.url);
  deleteExpandEdit(id);
  images = images.filter((item) => item.id !== id);
  emit();
}

export function getExpandEdit(id) {
  if (!edits.has(id)) edits.set(id, { bitmap: null, x: null, y: null, moved: false });
  return edits.get(id);
}

export function deleteExpandEdit(id) {
  release(edits.get(id));
  edits.delete(id);
  if (activeId === id) activeId = '';
}

export function clearExpandSession() {
  for (const image of images) URL.revokeObjectURL(image.url);
  for (const edit of edits.values()) release(edit);
  images = [];
  edits.clear();
  activeId = '';
  resetExpandSettings();
  emit();
}

export function getActiveExpandId() {
  return activeId;
}

export function setActiveExpandId(id) {
  activeId = id || '';
}

function emit() {
  for (const listener of listeners) listener(images);
}

function release(edit) {
  edit?.bitmap?.close();
}
