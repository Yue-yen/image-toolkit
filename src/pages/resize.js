import { imageDrop } from '../ui/empty-state.js';
import { advancedSettings, backgroundPicker, positionPicker, toolButton } from '../ui/editor-controls.js';
import { collapseExtraOptions, radioGroup, selectRadio, setRadioOptions } from '../ui/option-group.js';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import {
  clampCrop,
  cropAspect,
  defaultCrop,
  fixedBox,
  flipCrop,
  outputFilename,
  planFrame,
  resolveFormat,
  rotateCrop,
} from '../services/geometry.js';
import { drawPlan, flipAxis, rotateQuarter } from '../services/resize-render.js';
import { buildZipBlob, zipEntries } from '../services/compress-zip.js';
import { downloadBlob } from '../services/download.js';
import { readImageFiles } from '../services/intake.js';
import { addImages, clearImages, listImages, removeImage, subscribe } from '../state/library.js';
import {
  clearResizeSession,
  deleteEdit,
  getActiveId,
  getEdit,
  setActiveId,
  settingsState,
} from '../state/resize-session.js';

const settings = settingsState();

export function mountResize(workspace) {
  workspace.classList.add('image-editor');
  const { drop, input } = imageDrop('resize');

  const status = document.createElement('p');
  status.className = 'status';
  status.dataset.status = '';
  status.setAttribute('role', 'status');

  const layout = document.createElement('div');
  layout.className = 'editor-layout is-single';
  const list = document.createElement('div');
  list.className = 'editor-list editor-panel';
  const listTitle = document.createElement('h2');
  const thumbnails = document.createElement('div');
  thumbnails.className = 'editor-thumbnails';
  list.append(listTitle, thumbnails);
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
  const outputScroll = document.createElement('div');
  outputScroll.className = 'output-scroll checkerboard';
  const outputCanvas = document.createElement('canvas');
  outputScroll.append(outputCanvas);
  const addButton = toolButton('＋ 新增圖片', () => input.click());
  const previewToggle = document.createElement('input');
  previewToggle.type = 'checkbox';
  const previewControl = checkField('即時預覽輸出', previewToggle);
  const footer = document.createElement('div');
  footer.className = 'editor-preview-footer';
  footer.append(outputText, previewControl);
  workspaceColumn.append(toolbar, stage, footer, outputScroll);
  previewToggle.addEventListener('change', () => {
    outputScroll.hidden = !previewToggle.checked && settings.mode === 'fill';
    if (!outputScroll.hidden) paintCurrent();
  });

  const settingsRoot = document.createElement('div');
  settingsRoot.className = 'settings editor-panel resize-settings';
  const modeGroup = radioGroup('處理方式', 'resize-mode');
  setRadioOptions(modeGroup, [
    ['fill', '裁切'],
    ['fit', '完整保留'],
    ['scale', '僅轉檔'],
  ], settings.mode);
  const modeIcons = ['M6 3v13a2 2 0 0 0 2 2h13M3 6h13a2 2 0 0 1 2 2v13', 'M9 4H6a2 2 0 0 0-2 2v3m11-5h3a2 2 0 0 1 2 2v3M4 15v3a2 2 0 0 0 2 2h3m11-5v3a2 2 0 0 1-2 2h-3', 'M19 5v5h-5M5 19v-5h5m9-4a8 8 0 0 0-14 0m0 4a8 8 0 0 0 14 0'];
  modeGroup.querySelectorAll('label > span').forEach((caption, index) => {
    caption.insertAdjacentHTML('afterbegin', controlIcon(modeIcons[index]));
  });
  const modeHint = paragraph('');
  const ratioGroup = radioGroup('圖片比例', 'resize-ratio');
  setRadioOptions(ratioGroup, [
    ['original', '原始'],
    ['free', '自由'],
    ['1:1', '1:1'],
    ['4:3', '4:3'],
    ['16:9', '16:9'],
    ['9:16', '9:16'],
    ['3:4', '3:4'],
    ['3:2', '3:2'],
    ['2:3', '2:3'],
    ['2:1', '2:1'],
    ['custom', '自訂'],
  ], settings.ratio);
  const moreRatios = collapseExtraOptions(ratioGroup, 6);
  const customW = numberInput(settings.customW);
  const customH = numberInput(settings.customH);
  const customRow = pairRow('自訂比例', customW, customH);
  const sizeGroup = radioGroup('輸出尺寸', 'resize-size');
  sizeGroup.classList.add('resize-size-choice');
  setRadioOptions(sizeGroup, [['original', '維持尺寸'], ['custom', '自訂尺寸']], 'original');
  const sizeMethod = document.createElement('select');
  const sizeMethodField = field('尺寸設定方式', sizeMethod);
  const widthInput = numberInput(settings.width);
  const heightInput = numberInput(settings.height);
  const percentInput = numberInput(settings.percent);
  const widthField = field('寬度', widthInput);
  const heightField = field('高度', heightInput);
  const percentField = field('百分比', percentInput);
  const sizeHint = paragraph('');
  const formatGroup = radioGroup('圖片格式', 'resize-format');
  setRadioOptions(formatGroup, [
    ['jpeg', 'JPG'],
    ['png', 'PNG'],
    ['webp', 'WebP'],
  ], settings.format);
  const formatHint = paragraph('');
  const compressInput = document.createElement('input');
  compressInput.type = 'checkbox';
  const positioning = positionPicker(settings.position, changePosition);
  positioning.element.querySelector('.group-label').textContent = '快速定位';
  const fixedInput = document.createElement('input');
  fixedInput.type = 'checkbox';
  const fixedW = numberInput(settings.fixedWidth);
  const fixedH = numberInput(settings.fixedHeight);
  const xInput = numberInput('');
  const yInput = numberInput('');
  xInput.min = yInput.min = '0';
  xInput.dataset.x = '';
  yInput.dataset.y = '';
  const allowInput = document.createElement('input');
  allowInput.type = 'checkbox';
  const backgroundSelect = backgroundPicker(settings.background);
  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = settings.backgroundColor;
  const suffixInput = document.createElement('input');
  suffixInput.type = 'text';
  suffixInput.maxLength = 40;
  suffixInput.placeholder = '選填，例如 -web';
  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.className = 'button';
  downloadButton.dataset.download = '';
  downloadButton.textContent = '下載圖片';
  const clearButton = document.createElement('button');
  clearButton.type = 'button';
  clearButton.className = 'button secondary';
  clearButton.textContent = '清空';
  const note = document.createElement('p');
  note.className = 'file-meta';
  note.dataset.note = '';
  const fixedFields = pairRow('裁切寬高', fixedW, fixedH);
  fixedW.setAttribute('aria-label', '裁切寬度');
  fixedH.setAttribute('aria-label', '裁切高度');
  const coordinates = document.createElement('div');
  coordinates.className = 'settings resize-coordinates';
  const coordinateLabel = paragraph('精確位置（px）');
  coordinates.append(coordinateLabel, field('X', xInput), field('Y', yInput));
  const positioningRow = document.createElement('div');
  positioningRow.className = 'resize-positioning';
  positioningRow.append(positioning.element, coordinates);
  const cropControls = settingsBlock('裁切控制', checkField('固定裁切尺寸', fixedInput), fixedFields, positioningRow);
  const backgroundField = field('背景填補', backgroundSelect);
  backgroundField.classList.add('resize-inline-field');
  const advanced = advancedSettings(
    cropControls,
    settingsBlock('輸出控制',
      checkField('允許放大原圖', allowInput), backgroundField, field('自訂顏色', colorInput),
      paragraph('PNG、WebP 可保留透明背景，JPG 使用白色。')),
    settingsBlock('檔案設定',
      field('檔名後綴', suffixInput), paragraph('未填寫時保留原始檔名。')),
  );

  advanced.classList.add('resize-advanced');

  const basicBody = document.createElement('div');
  basicBody.className = 'settings resize-basic';
  basicBody.append(
    settingsBlock('', modeGroup, modeHint),
    settingsBlock('', ratioGroup, customRow),
    settingsBlock('', sizeGroup, sizeMethodField, widthField, heightField, percentField, sizeHint),
    settingsBlock('', formatGroup, formatHint, checkField('順便壓縮圖片', compressInput)),
  );

  const actions = document.createElement('div');
  actions.className = 'editor-actions';
  actions.append(downloadButton);
  settingsRoot.append(basicBody, advanced, note, actions);
  layout.append(list, workspaceColumn, settingsRoot);
  workspace.replaceChildren(drop, layout, status);

  toolbar.append(
    transformButton('向右旋轉', 'M20 11a8 8 0 1 0-2 6M20 4v7h-7', () => transformActive('rotate')),
    transformButton('水平翻轉', 'M12 3v18M9 6l-6 6 6 6zM15 6l6 6-6 6z', () => transformActive('flipX')),
    transformButton('垂直翻轉', 'M3 12h18M6 9l6-6 6 6zM6 15l6 6 6-6z', () => transformActive('flipY')),
    toolButton('重設', resetActive),
  );

  let cropper = null;
  let cropperKey = '';
  let applying = false;
  let busy = false;
  let stageToken = 0;
  let worker = null;

  writeForm();
  const unsubscribe = subscribe(onLibrary);
  onLibrary();

  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    ingest(files);
  });
  const unbindDrop = bindDrop(workspace, ingest);
  clearButton.addEventListener('click', () => {
    clearResizeSession();
    previewToggle.checked = false;
    advanced.open = false;
    moreRatios.open = false;
    writeForm();
    clearImages();
    setStatus('已清空圖片。');
  });
  modeGroup.addEventListener('change', (event) => {
    settings.mode = event.target.value;
    if (settings.mode === 'fit' && settings.sizeMode !== 'original' && settings.sizeMode !== 'canvas') {
      settings.sizeMode = 'canvas';
    }
    if (settings.mode !== 'fit' && settings.sizeMode === 'canvas') settings.sizeMode = 'original';
    fillSizeModes();
    applyVisibility();
    refreshStage();
  });
  ratioGroup.addEventListener('change', (event) => {
    settings.ratio = event.target.value;
    applyVisibility();
    recomputeCrops();
    refreshStage();
  });
  sizeGroup.addEventListener('change', (event) => {
    settings.sizeMode = event.target.value === 'original' ? 'original' : sizeMethod.value;
    applyVisibility();
    paintCurrent();
  });
  sizeMethod.addEventListener('change', () => {
    settings.sizeMode = sizeMethod.value;
    applyVisibility();
    paintCurrent();
  });
  bindText(widthInput, 'width', false, 'input');
  bindText(heightInput, 'height', false, 'input');
  bindText(percentInput, 'percent', false, 'input');
  bindText(customW, 'customW', true);
  bindText(customH, 'customH', true);
  bindText(fixedW, 'fixedWidth', true);
  bindText(fixedH, 'fixedHeight', true);
  bindText(suffixInput, 'suffix');
  formatGroup.addEventListener('change', (event) => {
    settings.format = event.target.value;
    applyVisibility();
    paintCurrent();
  });
  backgroundSelect.addEventListener('change', () => {
    settings.background = backgroundSelect.value;
    applyVisibility();
    paintCurrent();
  });
  colorInput.addEventListener('input', () => {
    settings.backgroundColor = colorInput.value;
    paintCurrent();
  });
  compressInput.addEventListener('change', () => {
    settings.compress = compressInput.checked;
  });
  allowInput.addEventListener('change', () => {
    settings.allowUpscale = allowInput.checked;
    paintCurrent();
  });
  fixedInput.addEventListener('change', () => {
    settings.fixed = fixedInput.checked;
    applyVisibility();
    recomputeCrops();
    refreshStage();
  });
  xInput.addEventListener('change', () => applyCoordinates());
  yInput.addEventListener('change', () => applyCoordinates());
  downloadButton.addEventListener('click', () => {
    if (listImages().length > 1) exportZip();
    else exportActive();
  });
  outputCanvas.addEventListener('pointerdown', startFitDrag);
  outputCanvas.addEventListener('pointermove', moveFitDrag);
  outputCanvas.addEventListener('pointerup', () => {
    drag = null;
  });
  list.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove]');
    if (remove) {
      deleteEdit(remove.dataset.remove);
      removeImage(remove.dataset.remove);
      return;
    }
    const pick = event.target.closest('[data-pick]');
    if (!pick || pick.dataset.pick === getActiveId()) return;
    setActiveId(pick.dataset.pick);
    renderList();
    list.querySelector('[aria-current=true]')?.focus();
    refreshStage();
  });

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

  let drag = null;

  return () => {
    stageToken += 1;
    unsubscribe();
    unbindDrop();
    workspace.classList.remove('image-editor');
    cropper?.destroy();
    worker?.terminate();
    window.removeEventListener('paste', onPaste);
    document.removeEventListener('dragover', stopBrowserOpen);
    document.removeEventListener('drop', stopBrowserOpen);
  };

  function onLibrary() {
    const images = listImages();
    if (!images.some((image) => image.id === getActiveId())) setActiveId(images[0]?.id ?? '');
    layout.classList.toggle('is-single', images.length < 2);
    layout.hidden = images.length === 0;
    list.hidden = images.length < 2;
    if (images.length === 0) settings.format = '';
    else if (!settings.format) settings.format = sourceFormatId(images[0]);
    selectRadio(formatGroup, settings.format);
    applyVisibility();
    drop.hidden = images.length > 0;
    clearButton.textContent = images.length > 1 ? '清除全部' : '清空';
    listTitle.textContent = `批次（${images.length}）`;
    if (images.length > 1) listTitle.after(addButton);
    else toolbar.append(addButton);
    (images.length > 1 ? list : toolbar).append(clearButton);
    renderList();
    downloadButton.disabled = images.length === 0 || busy;

    refreshStage();
  }

  function renderList() {
    thumbnails.replaceChildren(...(list.hidden ? [] : listImages().map(renderItem)));
  }

  function writeForm() {
    selectRadio(modeGroup, settings.mode);
    selectRadio(ratioGroup, settings.ratio);
    customW.value = settings.customW;
    customH.value = settings.customH;
    widthInput.value = settings.width;
    heightInput.value = settings.height;
    percentInput.value = settings.percent;
    selectRadio(formatGroup, settings.format);
    compressInput.checked = settings.compress;
    fixedInput.checked = settings.fixed;
    fixedW.value = settings.fixedWidth;
    fixedH.value = settings.fixedHeight;
    allowInput.checked = settings.allowUpscale;
    backgroundSelect.value = settings.background;
    colorInput.value = settings.backgroundColor;
    suffixInput.value = settings.suffix;
    positioning.select(settings.position);
    fillSizeModes();
    applyVisibility();
  }

  function fillSizeModes() {
    const options = settings.mode === 'fit'
      ? [['canvas', '指定畫布寬高']]
      : [['width', '指定寬度'], ['height', '指定高度'], ['max', '最大寬高'], ['percent', '百分比']];
    setSelectOptions(sizeMethod, options, settings.sizeMode === 'original' ? options[0][0] : settings.sizeMode);
    selectRadio(sizeGroup, settings.sizeMode === 'original' ? 'original' : 'custom');
  }

  function applyVisibility() {
    const fit = settings.mode === 'fit';
    modeHint.textContent = {
      fill: '裁掉多餘的部分，保留需要的畫面。',
      fit: '保留完整圖片，多出的畫布空間用背景填補。',
      scale: '保留完整畫面，可轉換格式或等比例縮放。',
    }[settings.mode];
    formatHint.textContent = {
      jpeg: '適合照片，透明區域以背景色填補。',
      png: '適合插畫、截圖及透明背景。',
      webp: '適合網站圖片，可保留透明背景。',
    }[settings.format] || '';
    ratioGroup.closest('.resize-setting-block').hidden = settings.mode !== 'fill';
    customRow.hidden = settings.ratio !== 'custom';
    sizeMethodField.hidden = settings.sizeMode === 'original' || fit;
    cropControls.hidden = settings.mode === 'scale';
    fixedInput.closest('label').hidden = fit;
    fixedFields.hidden = fit || !settings.fixed;
    widthField.hidden = !['width', 'max', 'canvas'].includes(settings.sizeMode);
    heightField.hidden = !['height', 'max', 'canvas'].includes(settings.sizeMode);
    percentField.hidden = settings.sizeMode !== 'percent';
    widthField.querySelector('span').textContent = fit ? '畫布寬度' : settings.sizeMode === 'max' ? '最大寬度' : '寬度';
    heightField.querySelector('span').textContent = fit ? '畫布高度' : settings.sizeMode === 'max' ? '最大高度' : '高度';
    colorInput.closest('.field').hidden = settings.background !== 'custom';
  }

  function changePosition(next) {
    if (next === settings.position) return;
    settings.position = next;
    positioning.select(next);
    repositionCrops();
    syncCropperData();
    paintCurrent();
  }

  function bindText(element, key, resetsCrop = false, event = 'change') {
    element.addEventListener(event, () => {
      settings[key] = key === 'percent' ? Number(element.value) || 100 : element.value;
      if (resetsCrop && (key === 'customW' || key === 'customH' || settings.fixed)) {
        recomputeCrops();
        refreshStage();
      } else {
        paintCurrent();
      }
    });
  }

  function recomputeCrops() {
    for (const image of listImages()) {
      const edit = getEdit(image.id);
      const size = sourceSize(image, edit);
      const fixed = fixedBox(settings);
      const aspect = fixed ? null : cropAspect(settings, size.width, size.height);
      const crop = defaultCrop(size.width, size.height, aspect, settings.position, fixed);
      edit.crop = { x: crop.x, y: crop.y, width: crop.width, height: crop.height };
    }
  }

  function repositionCrops() {
    for (const image of listImages()) {
      const edit = getEdit(image.id);
      const size = sourceSize(image, edit);
      const fixed = fixedBox(settings);
      const aspect = fixed ? null : cropAspect(settings, size.width, size.height);
      const current = edit.crop ?? defaultCrop(size.width, size.height, aspect, 'center', fixed);
      const placed = defaultCrop(size.width, size.height, null, settings.position, {
        width: current.width,
        height: current.height,
      });
      edit.crop = clampCrop(
        { x: placed.x, y: placed.y, width: current.width, height: current.height },
        size.width,
        size.height,
      );
      edit.fit = null;
    }
  }

  async function refreshStage() {
    const token = ++stageToken;
    const image = activeImage();
    if (!image) {
      destroyCropper();
      outputText.textContent = '';
      note.textContent = '';
      stage.hidden = true;
      outputScroll.hidden = true;
      return;
    }
    previewControl.hidden = settings.mode !== 'fill';
    outputScroll.hidden = settings.mode === 'fill' && !previewToggle.checked;
    const edit = getEdit(image.id);
    if (!edit.bitmap) {
      try {
        const bitmap = await createImageBitmap(image.file);
        if (token !== stageToken || getActiveId() !== image.id) {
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
    paintCurrent();
    if (settings.mode !== 'fill') {
      destroyCropper();
      stage.hidden = true;
      return;
    }
    stage.hidden = false;
    const aspect = cropAspect(settings, edit.bitmap.width, edit.bitmap.height);
    const key = `${image.id}:${edit.revision}:${Boolean(fixedBox(settings))}:${aspect}`;
    if (cropper && cropperKey === key) {
      syncCropperData();
      return;
    }
    const url = await previewUrl(edit);
    if (token !== stageToken) return;
    destroyCropper();
    cropperKey = key;
    imageEl.alt = `裁切：${image.name}`;
    if (imageEl.dataset.src !== url) {
      imageEl.dataset.src = url;
      imageEl.src = url;
    }
    applying = true;
    const tokenAtStart = token;
    const instance = new Cropper(imageEl, {
      viewMode: 1,
      dragMode: 'move',
      aspectRatio: aspect ?? Number.NaN,
      autoCropArea: 1,
      restore: false,
      guides: true,
      center: true,
      highlight: true,
      background: true,
      cropBoxMovable: true,
      cropBoxResizable: !fixedBox(settings),
      toggleDragModeOnDblclick: false,
      zoomOnWheel: false,
      zoomOnTouch: false,
      checkOrientation: false,
      ready() {
        if (tokenAtStart !== stageToken) {
          instance.destroy();
          return;
        }
        cropper = instance;
        const box = edit.crop ?? planFor(image, edit).crop;
        instance.setData(box);
        edit.crop = clampCrop(instance.getData(true), imageEl.naturalWidth || edit.bitmap.width, imageEl.naturalHeight || edit.bitmap.height);
        applying = false;
        paintCurrent();
      },
      cropend() {
        if (applying || busy || cropper !== instance) return;
        edit.crop = clampCrop(instance.getData(true), imageEl.naturalWidth, imageEl.naturalHeight);
        paintCurrent();
      },
    });
    if (tokenAtStart === stageToken) cropper = instance;
  }

  function syncCropperData() {
    const image = activeImage();
    if (!cropper || !image || settings.mode !== 'fill') return;
    const edit = getEdit(image.id);
    if (!edit.bitmap || !edit.crop) return;
    applying = true;
    cropper.setAspectRatio(cropAspect(settings, edit.bitmap.width, edit.bitmap.height) ?? Number.NaN);
    cropper.setData(edit.crop);
    applying = false;
  }

  function paintCurrent() {
    const image = activeImage();
    if (!image) return null;
    const edit = getEdit(image.id);
    if (!edit.bitmap) return null;
    const plan = planFor(image, edit);
    if (!outputScroll.hidden) {
      drawPlan(edit.bitmap, plan, outputCanvas);
      outputCanvas.style.maxWidth = `${outputCanvas.width}px`;
    }
    const singleSide = ['width', 'height'].includes(settings.sizeMode);
    sizeHint.textContent = settings.sizeMode === 'original' ? '' :
      `實際輸出 ${plan.width} × ${plan.height} px${singleSide ? ' · 另一邊依比例自動計算' : ''}${plan.notes.includes('upscale') ? ' · 已限制放大' : ''}`;
    sizeHint.hidden = settings.sizeMode === 'original';
    const detail = plan.fit
      ? `放上 ${plan.fit.dw}×${plan.fit.dh} · 畫布 ${plan.width}×${plan.height}`
      : `${settings.mode === 'fill' && plan.crop ? `裁切 ${plan.crop.width}×${plan.crop.height} · ` : ''}輸出 ${plan.width}×${plan.height}`;
    outputText.textContent = `圖片 ${edit.bitmap.width}×${edit.bitmap.height} · ${detail}`;
    note.textContent = noteText(plan);
    if (plan.crop && document.activeElement !== xInput && document.activeElement !== yInput) {
      xInput.value = String(plan.crop.x);
      yInput.value = String(plan.crop.y);
    }
    return plan;
  }

  function applyCoordinates() {
    const image = activeImage();
    if (!image) return;
    const edit = getEdit(image.id);
    const size = sourceSize(image, edit);
    const current = edit.crop ?? { x: 0, y: 0, width: size.width, height: size.height };
    edit.crop = clampCrop({ ...current, x: Number(xInput.value), y: Number(yInput.value) }, size.width, size.height);
    syncCropperData();
    paintCurrent();
  }

  async function transformActive(kind) {
    const image = activeImage();
    if (!image || busy) return;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const edit = getEdit(image.id);
    if (!edit.bitmap) edit.bitmap = await createImageBitmap(image.file);
    if (getActiveId() !== image.id) return;
    const oldWidth = edit.bitmap.width;
    const oldHeight = edit.bitmap.height;
    const canvas = kind === 'rotate' ? rotateQuarter(edit.bitmap) : flipAxis(edit.bitmap, kind === 'flipX' ? 'x' : 'y');
    const next = await createImageBitmap(canvas);
    const crop = edit.crop ?? { x: 0, y: 0, width: oldWidth, height: oldHeight };
    const moved = kind === 'rotate' ? rotateCrop(crop, oldHeight) : flipCrop(crop, oldWidth, oldHeight, kind === 'flipX' ? 'x' : 'y');
    edit.bitmap.close();
    edit.bitmap = next;
    edit.crop = clampCrop(moved, next.width, next.height);
    edit.revision += 1;
    refreshStage();
  }

  async function resetActive() {
    const image = activeImage();
    if (!image || busy) return;
    const edit = getEdit(image.id);
    edit.bitmap?.close();
    edit.bitmap = null;
    if (edit.previewUrl) URL.revokeObjectURL(edit.previewUrl);
    edit.previewUrl = '';
    edit.previewRevision = -1;
    edit.revision += 1;
    edit.crop = null;
    edit.fit = null;
    refreshStage();
  }

  function startFitDrag(event) {
    if (settings.mode !== 'fit' || busy) return;
    const image = activeImage();
    if (!image) return;
    const edit = getEdit(image.id);
    const plan = planFor(image, edit);
    if (!plan?.fit) return;
    outputCanvas.setPointerCapture(event.pointerId);
    drag = {
      px: event.clientX,
      py: event.clientY,
      x: plan.fit.x,
      y: plan.fit.y,
      scale: plan.fit.canvasW / outputCanvas.getBoundingClientRect().width,
    };
  }

  function moveFitDrag(event) {
    if (!drag) return;
    const image = activeImage();
    const edit = getEdit(image.id);
    edit.fit = {
      x: Math.round(drag.x + (event.clientX - drag.px) * drag.scale),
      y: Math.round(drag.y + (event.clientY - drag.py) * drag.scale),
    };
    paintCurrent();
  }

  async function exportActive() {
    const image = activeImage();
    if (!image || busy) return;
    const result = await runExport([image]);
    const item = result.done[0];
    if (!item) {
      setStatus(`${image.name} 輸出失敗。${result.failed[0]?.message || ''}`);
      return;
    }
    downloadBlob(item.blob, item.name);
    setStatus(`已交由瀏覽器下載 ${item.name}。輸出 ${item.width}×${item.height}。`);
  }

  async function exportZip() {
    if (busy || listImages().length < 2) return;
    const result = await runExport(listImages());
    if (!result.done.length) {
      setStatus('沒有可打包的圖片。');
      return;
    }
    let blob;
    let packed;
    try {
      packed = zipEntries(result.done.map((item) => ({ state: 'done', name: item.name, resultBlob: item.blob })));
      blob = await buildZipBlob(packed.entries);
    } catch {
      setStatus('ZIP 打包失敗，請重試。');
      return;
    }
    downloadBlob(blob, '裁切圖片.zip');
    const excluded = result.failed.map((item) => item.name).join('、');
    const renameNote = packed.renamed ? '同名檔案已加上 _1、_2。' : '';
    const excludedNote = excluded ? `未納入：${excluded}。` : '';
    setStatus(`已交由瀏覽器下載 ZIP，包含 ${packed.entries.length} 個成功項目。${excludedNote}${renameNote}`);
  }

  async function runExport(images) {
    busy = true;
    cropper?.disable();
    settingsRoot.inert = true;
    toolbar.inert = true;
    const done = [];
    const failed = [];
    try {
      for (let index = 0; index < images.length; index += 1) {
        const image = images[index];
        setStatus(`正在輸出 ${index + 1}/${images.length}：${image.name}`);
        try {
          done.push(await renderDownload(image));
        } catch (error) {
          failed.push({ name: image.name, message: error instanceof Error ? error.message : '輸出失敗' });
        }
      }
    } finally {
      busy = false;
      cropper?.enable();
      settingsRoot.inert = false;
      toolbar.inert = false;
      onLibrary();
    }
    return { done, failed };
  }

  async function renderDownload(image) {
    const edit = getEdit(image.id);
    const temporary = !edit.bitmap;
    const bitmap = edit.bitmap ?? (await createImageBitmap(image.file));
    try {
      const format = resolveFormat(sourceFormatId(image), settings.format);
      const plan = planFor(image, edit.bitmap ? edit : { ...edit, bitmap });
      if (settings.mode === 'fill' && !edit.crop && plan.crop) {
        edit.crop = { x: plan.crop.x, y: plan.crop.y, width: plan.crop.width, height: plan.crop.height };
      }
      const canvas = drawPlan(bitmap, plan);
      const blob = settings.compress ? await encodeSmart(canvas, format.id) : await plainBlob(canvas, format.mime);
      return {
        blob,
        name: outputFilename(image.name, format.ext, settings.suffix),
        width: canvas.width,
        height: canvas.height,
      };
    } finally {
      if (temporary) bitmap.close();
    }
  }

  function planFor(image, edit) {
    const format = resolveFormat(sourceFormatId(image), settings.format);
    return planFrame(edit.bitmap.width, edit.bitmap.height, edit, settings, format.id);
  }

  async function ingest(files) {
    if (!files.length || busy) return;
    setStatus('正在讀取圖片。');
    const { accepted, rejected } = await readImageFiles(files.map(namePastedFile));
    if (accepted.length) addImages(accepted);
    const loaded = accepted.length ? `已載入 ${accepted.length} 張。` : '沒有載入新的圖片。';
    const skipped = rejected.length ? `已略過：${rejected.join('')}` : '';
    setStatus(`${loaded}${skipped}`);
  }

  function renderItem(image) {
    const item = document.createElement('div');
    item.className = 'editor-item';
    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'editor-pick';
    pick.dataset.pick = image.id;
    if (image.id === getActiveId()) pick.setAttribute('aria-current', 'true');
    const thumb = document.createElement('img');
    thumb.src = image.url;
    thumb.alt = '';
    const name = document.createElement('span');
    name.textContent = image.name;
    pick.append(thumb, name);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button secondary';
    remove.dataset.remove = image.id;
    remove.textContent = '移除';
    remove.setAttribute('aria-label', `移除 ${image.name}`);
    item.append(pick, remove);
    return item;
  }

  function destroyCropper() {
    cropper?.destroy();
    cropper = null;
    cropperKey = '';
  }

  function setStatus(text) {
    status.textContent = text;
  }

  function encodeSmart(canvas, formatId) {
    worker ??= new Worker(new URL('../workers/encode.worker.js', import.meta.url), { type: 'module' });
    const pixels = new Uint8ClampedArray(canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data);
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timer = setTimeout(() => {
        worker.removeEventListener('message', onMessage);
        reject(new Error('壓縮逾時。'));
      }, 120000);
      const onMessage = (event) => {
        if (event.data?.id !== id) return;
        clearTimeout(timer);
        worker.removeEventListener('message', onMessage);
        if (!event.data.ok) reject(new Error(event.data.message || '壓縮失敗'));
        else resolve(new Blob([event.data.buffer], { type: event.data.mime }));
      };
      worker.addEventListener('message', onMessage);
      worker.postMessage({ id, formatId, width: canvas.width, height: canvas.height, pixels: pixels.buffer }, [pixels.buffer]);
    });
  }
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

function plainBlob(canvas, mime) {
  const quality = mime === 'image/jpeg' || mime === 'image/webp' ? 0.92 : undefined;
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('這個瀏覽器無法輸出此格式。'));
      else resolve(blob);
    }, mime, quality);
  });
}

function sourceSize(image, edit) {
  if (edit?.bitmap) return { width: edit.bitmap.width, height: edit.bitmap.height };
  return { width: image.width, height: image.height };
}

function sourceFormatId(image) {
  if (image.mime === 'image/jpeg') return 'jpeg';
  if (image.mime === 'image/webp') return 'webp';
  return 'png';
}

function noteText(plan) {
  const lines = [];
  if (plan.notes.includes('upscale')) lines.push(`要求的尺寸大於來源，已維持 ${plan.width}×${plan.height}，未放大。`);
  if (plan.notes.includes('fixed')) lines.push('固定裁切大於圖片，已縮小到圖片範圍。');
  if (plan.notes.includes('jpg-white')) lines.push('JPG 不支援透明，已用白色填補。');
  if (plan.fit && (plan.fit.dw < plan.width || plan.fit.dh < plan.height)) {
    lines.push(`圖片維持 ${plan.fit.dw}×${plan.fit.dh}，其餘是背景。`);
  }
  return lines.join('');
}

function activeImage() {
  return listImages().find((image) => image.id === getActiveId()) ?? null;
}

function controlIcon(path) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
}

function setSelectOptions(select, options, selected) {
  select.replaceChildren(...options.map(([value, text]) => new Option(text, value)));
  select.value = selected;
}

function settingsBlock(title, ...children) {
  const block = document.createElement('div');
  block.className = 'settings resize-setting-block';
  if (title) {
    const heading = document.createElement('h3');
    heading.textContent = title;
    block.append(heading);
  }
  block.append(...children);
  return block;
}

function transformButton(label, path, onClick) {
  const button = toolButton('', onClick);
  button.classList.add('resize-icon-button');
  button.title = label;
  button.setAttribute('aria-label', label);
  button.innerHTML = controlIcon(path);
  return button;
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

function pairRow(label, left, right) {
  const wrap = document.createElement('div');
  wrap.className = 'field';
  const span = document.createElement('span');
  span.textContent = label;
  const pair = document.createElement('div');
  pair.className = 'pair';
  pair.append(left, right);
  wrap.append(span, pair);
  return wrap;
}

function checkField(text, input) {
  const label = document.createElement('label');
  label.className = 'check';
  label.append(input, document.createTextNode(text));
  return label;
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
