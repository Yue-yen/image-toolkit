import { imageDrop } from '../ui/empty-state.js';
import { advancedSettings, backgroundPicker, positionPicker, toolButton } from '../ui/editor-controls.js';
import { collapseExtraOptions, radioGroup, selectRadio, setRadioOptions } from '../ui/option-group.js';
import { planExpand } from '../services/expand-geometry.js';
import { outputFilename, resolveFormat } from '../services/geometry.js';
import { drawPlan } from '../services/resize-render.js';
import { buildZipBlob, zipEntries } from '../services/compress-zip.js';
import { downloadBlob } from '../services/download.js';
import { readImageFiles } from '../services/intake.js';
import {
  addExpandImages,
  clearExpandSession,
  expandSettings,
  getActiveExpandId,
  getExpandEdit,
  listExpandImages,
  removeExpandImage,
  setActiveExpandId,
  subscribeExpand,
} from '../state/expand-session.js';

const settings = expandSettings();

export function mountExpand(workspace) {
  workspace.classList.add('image-editor');
  const { drop, input } = imageDrop('expand');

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
  stage.className = 'editor-stage expand-stage';
  const preview = document.createElement('div');
  preview.className = 'expand-preview checkerboard';
  const sourceBounds = document.createElement('div');
  sourceBounds.className = 'expand-source-bounds';
  sourceBounds.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  canvas.className = 'expand-canvas';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', '擴展預覽，可拖曳圖片調整位置');
  const sourcePreview = document.createElement('img');
  sourcePreview.className = 'expand-source';
  sourcePreview.alt = '';
  preview.append(canvas, sourceBounds);
  stage.append(preview, sourcePreview);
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
  const methodGroup = radioGroup('擴展方式', 'expand-method');
  setRadioOptions(methodGroup, [
    ['size', '指定寬高'],
    ['ratio', '比例'],
    ['percent', '百分比'],
    ['padding', '四邊留白'],
  ], settings.method);
  const methodHint = paragraph('');
  const widthInput = numberInput(settings.width, 1);
  const heightInput = numberInput(settings.height, 1);
  const widthField = field('畫布寬度', widthInput);
  const heightField = field('畫布高度', heightInput);
  const ratioGroup = radioGroup('畫布比例', 'expand-ratio');
  setRadioOptions(ratioGroup, [
    ['original', '原始'],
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
  const customW = numberInput(settings.customW, 1);
  const customH = numberInput(settings.customH, 1);
  const customRow = pairRow('自訂比例', customW, customH);
  const percentInput = numberInput(settings.percent, 0);
  const percentField = field('擴展百分比', percentInput);
  const padTop = numberInput(settings.padTop, 0);
  const padRight = numberInput(settings.padRight, 0);
  const padBottom = numberInput(settings.padBottom, 0);
  const padLeft = numberInput(settings.padLeft, 0);
  const padRow = document.createElement('div');
  padRow.className = 'settings';
  padRow.append(pairRow('上／下', padTop, padBottom), pairRow('左／右', padLeft, padRight));
  const positioning = positionPicker(settings.position, changePosition);
  const formatGroup = radioGroup('圖片格式', 'expand-format');
  setRadioOptions(formatGroup, [
    ['jpeg', 'JPG'],
    ['png', 'PNG'],
    ['webp', 'WebP'],
  ], settings.format);
  const compressInput = document.createElement('input');
  compressInput.type = 'checkbox';
  const backgroundSelect = backgroundPicker(settings.background);
  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = settings.backgroundColor;
  const colorField = field('自訂顏色', colorInput);
  const xInput = numberInput('', 0);
  const yInput = numberInput('', 0);
  const suffixInput = document.createElement('input');
  suffixInput.type = 'text';
  suffixInput.maxLength = 40;
  suffixInput.placeholder = '例如 -pad';
  const downloadButton = document.createElement('button');
  downloadButton.type = 'button';
  downloadButton.className = 'button';
  downloadButton.dataset.download = '';
  downloadButton.textContent = '下載圖片';
  const clearButton = document.createElement('button');
  clearButton.type = 'button';
  clearButton.className = 'button secondary';
  clearButton.textContent = '清空';

  const advancedBody = document.createElement('div');
  advancedBody.className = 'settings';
  advancedBody.append(
    pairRow('座標 X / Y', xInput, yInput),
    field('背景填補', backgroundSelect),
    colorField,
    field('檔名後綴', suffixInput),
    paragraph('座標只調整這張圖。原圖不可移出畫布。'),
  );
  const basicBody = document.createElement('div');
  basicBody.className = 'settings';
  basicBody.append(
    methodGroup,
    methodHint,
    widthField,
    heightField,
    ratioGroup,
    customRow,
    percentField,
    padRow,
    positioning.element,
    formatGroup,
    checkField('順便壓縮圖片！', compressInput),
  );
  const advanced = advancedSettings(advancedBody);
  const actions = document.createElement('div');
  actions.className = 'editor-actions';
  actions.append(downloadButton);
  settingsRoot.append(basicBody, advanced, actions);
  layout.append(list, workspaceColumn, settingsRoot);
  workspace.replaceChildren(drop, layout, status);

  const addButton = toolButton('＋ 新增圖片', () => input.click());
  toolbar.append(toolButton('重設位置', resetActive), addButton);

  let busy = false;
  let stageToken = 0;
  let worker = null;
  let drag = null;
  const stageObserver = new ResizeObserver(() => {
    if (!canvas.hidden && canvas.width) fitCanvas();
  });
  stageObserver.observe(stage);

  writeForm();
  const unsubscribe = subscribeExpand(onLibrary);
  onLibrary();

  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    ingest(files);
  });
  const unbindDrop = bindDrop(workspace, ingest);
  clearButton.addEventListener('click', () => {
    clearExpandSession();
    advanced.open = false;
    moreRatios.open = false;
    writeForm();
    setStatus('已清空圖片。');
  });
  methodGroup.addEventListener('change', (event) => {
    settings.method = event.target.value;
    applyVisibility();
    paintCurrent({ list: true });
  });
  ratioGroup.addEventListener('change', (event) => {
    settings.ratio = event.target.value;
    applyVisibility();
    paintCurrent({ list: true });
  });
  backgroundSelect.addEventListener('change', () => {
    settings.background = backgroundSelect.value;
    applyVisibility();
    paintCurrent();
  });
  formatGroup.addEventListener('change', (event) => {
    settings.format = event.target.value;
    paintCurrent({ list: true });
  });
  colorInput.addEventListener('input', () => {
    settings.backgroundColor = colorInput.value;
    paintCurrent();
  });
  compressInput.addEventListener('change', () => {
    settings.compress = compressInput.checked;
  });
  for (const [element, key] of [
    [widthInput, 'width'],
    [heightInput, 'height'],
    [percentInput, 'percent'],
    [customW, 'customW'],
    [customH, 'customH'],
  ]) bindValue(element, key);
  for (const [element, key] of [
    [padTop, 'padTop'],
    [padRight, 'padRight'],
    [padBottom, 'padBottom'],
    [padLeft, 'padLeft'],
  ]) bindPad(element, key);
  suffixInput.addEventListener('change', () => {
    settings.suffix = suffixInput.value;
  });
  xInput.addEventListener('change', () => applyCoordinates());
  yInput.addEventListener('change', () => applyCoordinates());
  downloadButton.addEventListener('click', () => {
    if (listExpandImages().length > 1) exportZip();
    else exportActive();
  });
  canvas.addEventListener('pointerdown', startDrag);
  canvas.addEventListener('pointermove', moveDrag);
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  list.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-remove]');
    if (remove) {
      removeExpandImage(remove.dataset.remove);
      return;
    }
    const pick = event.target.closest('[data-pick]');
    if (!pick || pick.dataset.pick === getActiveExpandId()) return;
    setActiveExpandId(pick.dataset.pick);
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
  const refit = () => {
    if (!canvas.hidden && canvas.width) fitCanvas();
  };
  window.addEventListener('paste', onPaste);
  window.addEventListener('resize', refit);
  document.addEventListener('dragover', stopBrowserOpen);
  document.addEventListener('drop', stopBrowserOpen);

  return () => {
    stageToken += 1;
    unsubscribe();
    unbindDrop();
    stageObserver.disconnect();
    workspace.classList.remove('image-editor');
    worker?.terminate();
    window.removeEventListener('paste', onPaste);
    window.removeEventListener('resize', refit);
    document.removeEventListener('dragover', stopBrowserOpen);
    document.removeEventListener('drop', stopBrowserOpen);
  };

  function onLibrary() {
    const images = listExpandImages();
    if (!images.some((image) => image.id === getActiveExpandId())) setActiveExpandId(images[0]?.id ?? '');
    layout.classList.toggle('is-single', images.length < 2);
    layout.hidden = images.length === 0;
    list.hidden = images.length < 2;
    if (images.length === 0) settings.format = '';
    else if (!settings.format) settings.format = sourceFormatId(images[0]);
    selectRadio(formatGroup, settings.format);
    drop.hidden = images.length > 0;
    clearButton.textContent = images.length > 1 ? '清除全部' : '清空';
    listTitle.textContent = `批次（${images.length}）`;
    if (images.length > 1) listTitle.after(addButton);
    else toolbar.append(addButton);
    (images.length > 1 ? list : toolbar).append(clearButton);
    renderList();
    applyVisibility();
    downloadButton.disabled = images.length === 0 || busy;
    refreshStage();
  }

  function renderList() {
    thumbnails.replaceChildren(...(list.hidden ? [] : listExpandImages().map(renderItem)));
  }

  function writeForm() {
    selectRadio(methodGroup, settings.method);
    selectRadio(ratioGroup, settings.ratio);
    widthInput.value = settings.width;
    heightInput.value = settings.height;
    customW.value = settings.customW;
    customH.value = settings.customH;
    percentInput.value = settings.percent;
    padTop.value = settings.padTop;
    padRight.value = settings.padRight;
    padBottom.value = settings.padBottom;
    padLeft.value = settings.padLeft;
    selectRadio(formatGroup, settings.format);
    compressInput.checked = settings.compress;
    backgroundSelect.value = settings.background;
    colorInput.value = settings.backgroundColor;
    suffixInput.value = settings.suffix;
    positioning.select(settings.position);
    applyVisibility();
  }

  function applyVisibility() {
    widthField.hidden = settings.method !== 'size';
    heightField.hidden = settings.method !== 'size';
    ratioGroup.hidden = settings.method !== 'ratio';
    customRow.hidden = settings.method !== 'ratio' || settings.ratio !== 'custom';
    percentField.hidden = settings.method !== 'percent';
    padRow.hidden = settings.method !== 'padding';
    positioning.element.hidden = settings.method === 'padding';
    colorField.hidden = settings.background !== 'custom';
    methodHint.textContent = methodHintText();
  }

  function changePosition(next) {
    if (next === settings.position) return;
    settings.position = next;
    positioning.select(next);
    clearPlacements();
    paintCurrent({ list: true });
  }

  function bindValue(element, key) {
    element.addEventListener('change', () => {
      settings[key] = element.value;
      paintCurrent({ list: true });
    });
  }

  function bindPad(element, key) {
    element.addEventListener('change', () => {
      settings[key] = element.value;
      clearPlacements();
      paintCurrent({ list: true });
    });
  }

  function clearPlacements() {
    for (const image of listExpandImages()) {
      const edit = getExpandEdit(image.id);
      edit.moved = false;
      edit.x = null;
      edit.y = null;
    }
  }

  async function refreshStage() {
    const token = ++stageToken;
    const image = activeImage();
    if (!image) {
      canvas.hidden = true;
      preview.hidden = true;
      sourcePreview.hidden = true;
      outputText.textContent = '';
      note.textContent = '';
      stage.hidden = true;
      return;
    }
    stage.hidden = false;
    const edit = getExpandEdit(image.id);
    if (!edit.bitmap) {
      try {
        const bitmap = await createImageBitmap(image.file);
        if (token !== stageToken || getActiveExpandId() !== image.id) {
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
    paintCurrent({ list: true });
  }

  function paintCurrent({ list = false } = {}) {
    const image = activeImage();
    if (!image) return null;
    const edit = getExpandEdit(image.id);
    if (!edit.bitmap) return null;
    const plan = planFor(image, edit);
    const failed = !plan.ok;
    canvas.hidden = failed;
    preview.hidden = failed;
    sourcePreview.hidden = !failed;
    canvas.classList.toggle('is-locked', failed || busy);
    if (failed) {
      sourcePreview.src = image.url;
      sourcePreview.alt = image.name;
    } else {
      drawPlan(edit.bitmap, plan, canvas);
      const { x, y } = plan.placement;
      sourceBounds.hidden = plan.width === edit.bitmap.width && plan.height === edit.bitmap.height;
      sourceBounds.style.left = `${100 * x / plan.width}%`;
      sourceBounds.style.top = `${100 * y / plan.height}%`;
      sourceBounds.style.width = `${100 * edit.bitmap.width / plan.width}%`;
      sourceBounds.style.height = `${100 * edit.bitmap.height / plan.height}%`;
      fitCanvas();
      requestAnimationFrame(() => {
        if (!canvas.hidden && canvas.width) fitCanvas();
      });
      canvas.setAttribute('aria-label', `${image.name}，原圖 ${edit.bitmap.width}×${edit.bitmap.height}，畫布 ${plan.width}×${plan.height}`);
    }
    outputText.textContent = failed
      ? `原圖 ${edit.bitmap.width}×${edit.bitmap.height}${plan.width && plan.height ? ` · 畫布 ${plan.width}×${plan.height}` : ''} · 無法擴展`
      : `原圖 ${edit.bitmap.width}×${edit.bitmap.height} · 畫布 ${plan.width}×${plan.height} · 位置 ${plan.placement.x}, ${plan.placement.y}`;
    note.className = failed ? 'expand-error' : 'file-meta';
    note.textContent = failed
      ? plan.message
      : describeExpansion(plan, edit.bitmap);
    if (plan.ok) {
      xInput.value = String(plan.placement.x);
      yInput.value = String(plan.placement.y);
    }
    if (list) renderList();
    return plan;
  }

  function describeExpansion(plan, bitmap) {
    const { x, y } = plan.placement;
    const right = plan.width - bitmap.width - x;
    const bottom = plan.height - bitmap.height - y;
    const edges = sourceBounds.hidden ? '原圖與輸出畫布邊界重合' : '實線為輸出畫布，虛線為原圖';
    const jpegNote = plan.notes.includes('jpg-white') ? ' · JPG 以白色填補透明區域' : '';
    return `${edges} · 新增留白（px）上 ${y}、右 ${right}、下 ${bottom}、左 ${x}${jpegNote}`;
  }

  function fitCanvas() {
    const style = getComputedStyle(stage);
    const availableWidth = stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const availableHeight = stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    const scale = Math.min(availableWidth / canvas.width, availableHeight / canvas.height, 1);
    if (!Number.isFinite(scale) || scale <= 0) return;
    canvas.style.width = `${Math.max(1, Math.floor(canvas.width * scale))}px`;
    canvas.style.height = `${Math.max(1, Math.floor(canvas.height * scale))}px`;
  }

  function applyCoordinates() {
    const image = activeImage();
    if (!image || busy) return;
    const edit = getExpandEdit(image.id);
    edit.moved = true;
    edit.x = Number(xInput.value);
    edit.y = Number(yInput.value);
    paintCurrent();
  }

  function resetActive() {
    const image = activeImage();
    if (!image || busy) return;
    const edit = getExpandEdit(image.id);
    edit.moved = false;
    edit.x = null;
    edit.y = null;
    paintCurrent();
  }

  function startDrag(event) {
    if (busy || canvas.hidden) return;
    const image = activeImage();
    if (!image) return;
    const plan = planFor(image);
    if (!plan?.ok) return;
    const scale = canvasScale();
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * scale;
    const y = (event.clientY - rect.top) * scale;
    const box = plan.draw;
    if (x < box.dx || y < box.dy || x >= box.dx + box.dw || y >= box.dy + box.dh) return;
    canvas.setPointerCapture(event.pointerId);
    drag = { pointerX: event.clientX, pointerY: event.clientY, x: box.dx, y: box.dy, scale };
  }

  function moveDrag(event) {
    if (!drag) return;
    const image = activeImage();
    if (!image) return;
    const edit = getExpandEdit(image.id);
    edit.moved = true;
    edit.x = Math.round(drag.x + (event.clientX - drag.pointerX) * drag.scale);
    edit.y = Math.round(drag.y + (event.clientY - drag.pointerY) * drag.scale);
    paintCurrent();
  }

  function endDrag() {
    drag = null;
  }

  function canvasScale() {
    const width = canvas.getBoundingClientRect().width;
    return width ? canvas.width / width : 1;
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
    setStatus(`已交由瀏覽器下載 ${item.name}。畫布 ${item.width}×${item.height}，原圖 ${item.imageWidth}×${item.imageHeight} 位於 ${item.x}, ${item.y}。`);
  }

  async function exportZip() {
    if (busy || listExpandImages().length < 2) return;
    const result = await runExport(listExpandImages());
    if (!result.done.length) {
      const excluded = result.failed.map((item) => item.name).join('、');
      setStatus(excluded ? `沒有可打包的圖片。未納入：${excluded}。` : '沒有可打包的圖片。');
      return;
    }
    let packed;
    let blob;
    try {
      packed = zipEntries(result.done.map((item) => ({ state: 'done', name: item.name, resultBlob: item.blob })));
      blob = await buildZipBlob(packed.entries);
    } catch {
      setStatus('ZIP 打包失敗，請重試。');
      return;
    }
    downloadBlob(blob, '畫布擴展.zip');
    const excluded = result.failed.map((item) => item.name).join('、');
    const renameNote = packed.renamed ? '同名檔案已加上 _1、_2。' : '';
    const excludedNote = excluded ? `未納入：${excluded}。` : '';
    setStatus(`已交由瀏覽器下載 ZIP，包含 ${packed.entries.length} 個成功項目。${excludedNote}${renameNote}`);
  }

  async function runExport(images) {
    busy = true;
    settingsRoot.inert = true;
    toolbar.inert = true;
    canvas.classList.add('is-locked');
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
      settingsRoot.inert = false;
      toolbar.inert = false;
      canvas.classList.remove('is-locked');
      onLibrary();
    }
    return { done, failed };
  }

  async function renderDownload(image) {
    const edit = getExpandEdit(image.id);
    const temporary = !edit.bitmap;
    const bitmap = edit.bitmap ?? (await createImageBitmap(image.file));
    try {
      const format = resolveFormat(sourceFormatId(image), settings.format);
      const plan = planExpand(bitmap.width, bitmap.height, edit, settings, format.id);
      if (!plan.ok) throw new Error(plan.message);
      const output = drawPlan(bitmap, plan);
      const blob = settings.compress ? await encodeSmart(output, format.id) : await plainBlob(output, format.mime);
      return {
        blob,
        name: outputFilename(image.name, format.ext, settings.suffix),
        width: output.width,
        height: output.height,
        imageWidth: bitmap.width,
        imageHeight: bitmap.height,
        x: plan.placement.x,
        y: plan.placement.y,
      };
    } finally {
      if (temporary) bitmap.close();
    }
  }

  function planFor(image, edit = getExpandEdit(image.id)) {
    const format = resolveFormat(sourceFormatId(image), settings.format);
    const width = edit.bitmap?.width || image.width;
    const height = edit.bitmap?.height || image.height;
    return planExpand(width, height, edit, settings, format.id);
  }

  async function ingest(files) {
    if (!files.length || busy) return;
    setStatus('正在讀取圖片。');
    const { accepted, rejected } = await readImageFiles(files.map(namePastedFile));
    if (accepted.length) addExpandImages(accepted);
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
    if (image.id === getActiveExpandId()) pick.setAttribute('aria-current', 'true');
    const thumb = document.createElement('img');
    thumb.src = image.url;
    thumb.alt = '';
    const name = document.createElement('span');
    name.textContent = image.name;
    pick.append(thumb, name);
    const plan = planFor(image);
    if (plan.reason === 'smaller') {
      pick.classList.add('is-invalid');
      const problem = document.createElement('small');
      problem.className = 'expand-problem';
      problem.textContent = '畫布小於原圖';
      pick.append(problem);
    }
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'button secondary';
    remove.dataset.remove = image.id;
    remove.textContent = '移除';
    remove.setAttribute('aria-label', `移除 ${image.name}`);
    item.append(pick, remove);
    return item;
  }

  function setStatus(text) {
    status.textContent = text;
  }

  function encodeSmart(output, formatId) {
    worker ??= new Worker(new URL('../workers/encode.worker.js', import.meta.url), { type: 'module' });
    const pixels = new Uint8ClampedArray(output.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, output.width, output.height).data);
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
      worker.postMessage({ id, formatId, width: output.width, height: output.height, pixels: pixels.buffer }, [pixels.buffer]);
    });
  }
}

function plainBlob(output, mime) {
  const quality = mime === 'image/jpeg' || mime === 'image/webp' ? 0.92 : undefined;
  return new Promise((resolve, reject) => {
    output.toBlob((blob) => {
      if (!blob) reject(new Error('這個瀏覽器無法輸出此格式。'));
      else resolve(blob);
    }, mime, quality);
  });
}

function sourceFormatId(image) {
  if (image.mime === 'image/jpeg') return 'jpeg';
  if (image.mime === 'image/webp') return 'webp';
  return 'png';
}

function methodHintText() {
  if (settings.method === 'size') return '所有成功的圖片使用同一個畫布尺寸。';
  if (settings.method === 'ratio') return '每張圖各自算出能容納原圖的最小畫布。';
  if (settings.method === 'percent') return '百分比是相對原圖增加的畫布。50 代表畫布變成 150%，原圖不縮放。';
  return '四邊留白決定畫布。位置由左側與上方留白決定，仍可拖曳單張微調。';
}

function numberInput(value, min) {
  const element = document.createElement('input');
  element.type = 'number';
  element.min = String(min);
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

function activeImage() {
  return listExpandImages().find((image) => image.id === getActiveExpandId()) ?? null;
}
