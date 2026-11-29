const defaults = () => ({
  mode: 'fill',
  ratio: 'original',
  customW: 16,
  customH: 9,
  sizeMode: 'original',
  width: '',
  height: '',
  percent: 100,
  format: '',
  compress: false,
  position: 'center',
  allowUpscale: false,
  background: 'auto',
  backgroundColor: '#ffffff',
  suffix: '',
  fixed: false,
  fixedWidth: '',
  fixedHeight: '',
});

const settings = defaults();
const edits = new Map();
let activeId = '';

export function settingsState() {
  return settings;
}

export function resetSettings() {
  Object.assign(settings, defaults());
}

export function getEdit(id) {
  if (!edits.has(id)) {
    edits.set(id, {
      bitmap: null,
      previewUrl: '',
      previewRevision: -1,
      revision: 0,
      crop: null,
      fit: null,
    });
  }
  return edits.get(id);
}

export function deleteEdit(id) {
  release(edits.get(id));
  edits.delete(id);
  if (activeId === id) activeId = '';
}

export function clearResizeSession() {
  for (const edit of edits.values()) release(edit);
  edits.clear();
  activeId = '';
  resetSettings();
}

export function getActiveId() {
  return activeId;
}

export function setActiveId(id) {
  activeId = id || '';
}

function release(edit) {
  if (!edit) return;
  edit.bitmap?.close();
  if (edit.previewUrl) URL.revokeObjectURL(edit.previewUrl);
}
