let images = [];
const listeners = new Set();

function emit() {
  for (const listener of listeners) listener(images);
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function listImages() {
  return images;
}

export function addImages(items) {
  images = [...images, ...items];
  emit();
}

export function removeImage(id) {
  const image = images.find((item) => item.id === id);
  if (image) URL.revokeObjectURL(image.url);
  images = images.filter((item) => item.id !== id);
  emit();
}

export function clearImages() {
  for (const image of images) URL.revokeObjectURL(image.url);
  images = [];
  emit();
}
