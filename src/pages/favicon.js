import { imageDrop } from '../ui/empty-state.js';
import { toolButton } from '../ui/editor-controls.js';
import { radioGroup, selectRadio, setRadioOptions } from '../ui/option-group.js';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import { clampCrop, defaultCrop, outputFilename } from '../services/geometry.js';
import { encodeIco, resolveFaviconSize } from '../services/ico.js';
import { downloadBlob } from '../services/download.js';
import { readImageFiles } from '../services/intake.js';
import {
  clearFaviconSession,
  faviconSettings,
  getFaviconImage,
  setFaviconImage,
  subscribeFavicon,
} from '../state/favicon-session.js';

const settings = faviconSettings();

export function mountFavicon(workspace) {
  workspace.classList.add('image-editor');
  const { drop, input } = imageDrop('favicon');

  const status = document.createElement('p');
  status.className = 'status';
  status.dataset.status = '';
  status.setAttribute('role', 'status');

  const layout = document.createElement('div');
  layout.className = 'editor-layout is-single';
  const workspaceColumn = document.createElement('div');
  workspaceColumn.className = 'editor-workspace editor-panel editor-sticky-workspace';
  const toolbar = document.createElement('div');
  toolbar.className = 'workspace-tools';
  const stage = document.createElement('div');
  stage.className = 'editor-stage checkerboard';
  const imageEl = document.createElement('img');
  imageEl.alt = '';
  stage.append(imageEl);
  const outputText = document.createElement('p');
  outputText.dataset.output = '';
  const note = document.createElement('p');
  note.dataset.note = '';
  const footer = document.createElement('div');
  footer.className = 'editor-preview-footer';
  footer.append(outputText, note);
  workspaceColumn.append(toolbar, stage, footer);

  const settingsRoot = document.createElement('div');
  settingsRoot.className = 'settings editor-panel';
  const sizeGroup = radioGroup('輸出尺寸', 'favicon-size');
  setRadioOptions(sizeGroup, [
    ['16', '16'],
    ['32', '32'],
    ['48', '48'],
    ['64', '64'],
    ['128', '128'],
    ['256', '256'],
    ['custom', '自訂'],
  ], settings.size);
  const customInput = numberInput(settings.custom);
  const customField = field('自訂邊長', customInput);
  const formatGroup = radioGroup('圖片格式', 'favicon-format');
  setRadioOptions(formatGroup, [
    ['png', 'PNG'],
    ['ico', 'ICO'],
  ], settings.format);
  const limitNote = paragraph('透明背景會保留。ICO 只輸出一個尺寸，最大 256 px。');
  const settingsTitle = document.createElement('h2');
  settingsTitle.textContent = '圖示設定';
  const basicBody = document.createElement('div');
  basicBody.className = 'settings';
  basicBody.append(sizeGroup, customField, formatGroup, limitNote);
  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.className = 'button';
  downloadButton.dataset.download = '';
  downloadButton.textContent = '下載圖示';
  const replaceButton = toolButton('更換圖片', () => input.click());
  const clearButton = toolButton('清空', () => {
    destroyCropper();
    clearFaviconSession();
    writeForm();
    setStatus('已清空圖片。');
  });
  const actions = document.createElement('div');
  actions.className = 'editor-actions';
  actions.append(downloadButton);
  settingsRoot.append(settingsTitle, basicBody, actions);
  layout.append(workspaceColumn, settingsRoot);
  workspace.replaceChildren(drop, layout, status);
  toolbar.append(toolButton('重設裁切', resetCrop), replaceButton, clearButton);

  let cropper = null;
  let applying = false;
  let busy = false;
  let stageToken = 0;

  writeForm();
  const unsubscribe = subscribeFavicon(onImage);
  onImage();

  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    ingest(files);
  });
  const unbindDrop = bindDrop(workspace, ingest);
  sizeGroup.addEventListener('change', (event) => {
    settings.size = event.target.value;
    applyVisibility();
    paintCurrent();
  });
  formatGroup.addEventListener('change', (event) => {
    settings.format = event.target.value;
    paintCurrent();
  });
  customInput.addEventListener('change', () => {
    settings.custom = customInput.value;
    paintCurrent();
  });
  downloadButton.addEventListener('click', exportIcon);
  const onPaste = (event) => {
    const files = [...(event.clipboardData?.items ?? [])]
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean)
      .map(namePastedFile);
    if (!files.length) return;
    event.preventDefault();
    ingest(files);
  };
  const stopBrowserOpen = (event) => {
    if ([...(event.dataTransfer?.types ?? [])].includes('Files')) event.preventDefault();
  };
  window.addEventListener('paste', onPaste);
  document.addEventListener('dragover', stopBrowserOpen);
  document.addEventListener('drop', stopBrowserOpen);

  return () => {
    stageToken += 1;
    unsubscribe();
    unbindDrop();
    destroyCropper();
    workspace.classList.remove('image-editor');
    window.removeEventListener('paste', onPaste);
    document.removeEventListener('dragover', stopBrowserOpen);
    document.removeEventListener('drop', stopBrowserOpen);
  };

  function onImage() {
    const image = getFaviconImage();
    layout.hidden = !image;
    drop.hidden = Boolean(image);
    downloadButton.disabled = !image || busy;
    replaceButton.disabled = busy;
    clearButton.disabled = busy;
    if (!image) {
      destroyCropper();
      outputText.textContent = '';
      note.textContent = '';
      stage.hidden = true;
      return;
    }
    refreshStage();
  }

  function writeForm() {
    selectRadio(sizeGroup, settings.size);
    selectRadio(formatGroup, settings.format);
    customInput.value = settings.custom;
    applyVisibility();
  }

  function applyVisibility() {
    customField.hidden = settings.size !== 'custom';
  }

  async function refreshStage() {
    const token = ++stageToken;
    const image = getFaviconImage();
    if (!image) return;
    const edit = image.edit;
    if (!edit.bitmap) {
      try {
        const bitmap = await createImageBitmap(image.file);
        if (token !== stageToken || getFaviconImage() !== image) {
          bitmap.close();
          return;
        }
        edit.bitmap = bitmap;
      } catch {
        setStatus(`${image.name} 無法解碼，可能已損壞。`);
        return;
      }
    }
    if (token !== stageToken) return;
    stage.hidden = false;
    const url = await previewUrl(edit);
    if (token !== stageToken) return;
    if (!cropper) {
      imageEl.alt = `裁切：${image.name}`;
      imageEl.src = url;
      mountCropper(token);
      return;
    }
    paintCurrent();
    syncCropper();
  }

  function mountCropper(token) {
    const image = getFaviconImage();
    if (!image?.edit.bitmap) return;
    applying = true;
    const instance = new Cropper(imageEl, {
      viewMode: 1,
      dragMode: 'move',
      aspectRatio: 1,
      autoCropArea: 1,
      restore: false,
      guides: true,
      center: true,
      highlight: true,
      background: true,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: false,
      zoomOnWheel: false,
      zoomOnTouch: false,
      checkOrientation: false,
      ready() {
        if (token !== stageToken) {
          instance.destroy();
          return;
        }
        cropper = instance;
        const edit = image.edit;
        const box = edit.crop ?? defaultCrop(edit.bitmap.width, edit.bitmap.height, 1, 'center', null);
        instance.setData(box);
        edit.crop = clampCrop(instance.getData(true), edit.bitmap.width, edit.bitmap.height);
        applying = false;
        paintCurrent();
      },
      cropend() {
        if (applying || busy || cropper !== instance) return;
        const edit = image.edit;
        edit.crop = clampCrop(instance.getData(true), edit.bitmap.width, edit.bitmap.height);
        paintCurrent();
      },
    });
    if (token === stageToken) cropper = instance;
  }

  function syncCropper() {
    const image = getFaviconImage();
    if (!cropper || !image?.edit.crop) return;
    applying = true;
    cropper.setAspectRatio(1);
    cropper.setData(image.edit.crop);
    applying = false;
  }

  function paintCurrent() {
    const image = getFaviconImage();
    const edit = image?.edit;
    if (!edit?.bitmap || !edit.crop) return null;
    const resolved = resolveFaviconSize(settings);
    const crop = edit.crop;
    outputText.textContent = `原圖 ${edit.bitmap.width}×${edit.bitmap.height} · 裁切 ${crop.width}×${crop.height}${resolved.ok ? ` · 輸出 ${resolved.size}×${resolved.size}` : ''}`;
    note.className = resolved.ok ? 'file-meta' : 'favicon-error';
    note.textContent = resolved.ok ? '透明區域會保留。' : resolved.message;
    downloadButton.disabled = !resolved.ok || busy;
    if (!resolved.ok) return null;
    return { bitmap: edit.bitmap, resolved, crop };
  }

  function resetCrop() {
    const image = getFaviconImage();
    const edit = image?.edit;
    if (!edit?.bitmap || busy) return;
    edit.crop = defaultCrop(edit.bitmap.width, edit.bitmap.height, 1, 'center', null);
    syncCropper();
    paintCurrent();
  }

  async function exportIcon() {
    const image = getFaviconImage();
    if (!image || busy) return;
    const rendered = paintCurrent();
    if (!rendered) {
      setStatus(resolveFaviconSize(settings).message || '無法輸出圖示。');
      return;
    }
    busy = true;
    downloadButton.disabled = true;
    try {
      const extension = rendered.resolved.format === 'ico' ? 'ico' : 'png';
      const canvas = drawIcon(rendered.bitmap, rendered.crop, rendered.resolved.size);
      const blob = rendered.resolved.format === 'ico'
        ? new Blob([encodeIco(new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer()), rendered.resolved.size)], { type: 'image/x-icon' })
        : await canvasBlob(canvas);
      const name = outputFilename(image.name, extension, '');
      downloadBlob(blob, name);
      setStatus(`已交由瀏覽器下載 ${name}。輸出 ${rendered.resolved.size}×${rendered.resolved.size}。`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '輸出失敗。');
    } finally {
      busy = false;
      downloadButton.disabled = !resolveFaviconSize(settings).ok;
    }
  }

  async function ingest(files) {
    if (!files.length || busy) return;
    setStatus('正在讀取圖片。');
    const { accepted, rejected } = await readImageFiles(files.map(namePastedFile));
    if (accepted.length) {
      destroyCropper();
      setFaviconImage(accepted[0]);
    }
    const loaded = accepted.length ? '已載入 1 張。' : '沒有載入圖片。';
    const extra = accepted.length > 1 ? '這個工具一次只處理一張，已使用第一張。' : '';
    const skipped = rejected.length ? `已略過：${rejected.join('')}` : '';
    setStatus(`${loaded}${extra}${skipped}`);
  }

  function destroyCropper() {
    cropper?.destroy();
    cropper = null;
    applying = false;
  }

  function setStatus(text) {
    status.textContent = text;
  }
}

function drawIcon(source, crop, size, canvas = document.createElement('canvas')) {
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = crop.width !== size || crop.height !== size;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, size, size);
  ctx.drawImage(source, crop.x, crop.y, crop.width, crop.height, 0, 0, size, size);
  return canvas;
}

function canvasBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('這個瀏覽器無法輸出 PNG。'));
      else resolve(blob);
    }, 'image/png');
  });
}

function previewUrl(edit) {
  if (edit.previewUrl && edit.previewRevision === edit.revision) return Promise.resolve(edit.previewUrl);
  const canvas = document.createElement('canvas');
  canvas.width = edit.bitmap.width;
  canvas.height = edit.bitmap.height;
  canvas.getContext('2d').drawImage(edit.bitmap, 0, 0);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (edit.previewUrl) URL.revokeObjectURL(edit.previewUrl);
      edit.previewUrl = URL.createObjectURL(blob);
      edit.previewRevision = edit.revision;
      resolve(edit.previewUrl);
    }, 'image/png');
  });
}

function numberInput(value) {
  const element = document.createElement('input');
  element.type = 'number';
  element.min = '1';
  element.step = '1';
  element.value = value === undefined || value === null ? '' : String(value);
  return element;
}

function field(label, control) {
  const wrap = document.createElement('label');
  wrap.className = 'field';
  const span = document.createElement('span');
  span.textContent = label;
  wrap.append(span, control);
  return wrap;
}

function paragraph(text) {
  const element = document.createElement('p');
  element.className = 'file-meta';
  element.textContent = text;
  return element;
}

function bindDrop(zone, onFiles) {
  let depth = 0;
  const onEnter = (event) => {
    event.preventDefault();
    depth += 1;
    zone.classList.add('is-hot');
  };
  const onOver = (event) => {
    event.preventDefault();
  };
  const onLeave = () => {
    depth -= 1;
    if (depth <= 0) {
      depth = 0;
      zone.classList.remove('is-hot');
    }
  };
  const onDrop = (event) => {
    event.preventDefault();
    depth = 0;
    zone.classList.remove('is-hot');
    onFiles([...(event.dataTransfer?.files ?? [])]);
  };
  zone.addEventListener('dragenter', onEnter);
  zone.addEventListener('dragover', onOver);
  zone.addEventListener('dragleave', onLeave);
  zone.addEventListener('drop', onDrop);
  return () => {
    zone.removeEventListener('dragenter', onEnter);
    zone.removeEventListener('dragover', onOver);
    zone.removeEventListener('dragleave', onLeave);
    zone.removeEventListener('drop', onDrop);
  };
}

function namePastedFile(file) {
  if (file.name && file.name !== 'image.png') return file;
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/webp' ? 'webp' : 'png';
  return new File([file], `貼上的圖片.${extension}`, { type: file.type || 'image/png' });
}
