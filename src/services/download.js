export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || 'image';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
