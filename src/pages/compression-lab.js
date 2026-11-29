import { decisionSummary } from '../compression/decisions.js';
import { detectImageFormat } from '../compression/format.js';
import { inspectPixels } from '../compression/pixels.js';
import { DIFF_MAX_PIXELS, MAX_FILE_BYTES } from '../compression/limits.js';
import {
  formatByteCount,
  formatBytes,
  formatCount,
  formatDuration,
  formatSavings,
} from '../compression/display.js';
import { downloadBlob } from '../services/download.js';

const percentFormat = new Intl.NumberFormat('zh-Hant', {
  maximumFractionDigits: 2,
});

export function mountCompressionLab(root) {
  root.innerHTML = template();
  const els = bind(root);
  const state = {
    jobId: 0,
    running: false,
    source: null,
    originalFile: null,
    originalUrl: '',
    previewWidth: 0,
    previewHeight: 0,
    profiles: [],
    results: new Map(),
    selectedId: '',
    activeProfileId: '',
    reference: null,
    referenceUrl: '',
  };
  let quantizer = null;

  const worker = new Worker(new URL('../workers/compression-lab.worker.js', import.meta.url), {
    type: 'module',
  });
  worker.onerror = (event) => {
    setStatus(`壓縮引擎無法啟動：${event.message || '請重新整理後再試'}`);
  };
  worker.onmessage = (event) => handleWorkerMessage(event.data);

  bindFileInput(els.originalInput, (files) => {
    const note = files.length > 1 ? '一次處理一張，已使用第一個檔案。' : '';
    acceptOriginal(files[0], note);
  });
  bindFileInput(els.referenceInput, (files) => {
    acceptReference(files[0]);
  });
  bindDrop(els.originalDrop, (file, files) => {
    const note = files.length > 1 ? '一次處理一張，已使用第一個檔案。' : '';
    acceptOriginal(file, note);
  });
  bindDrop(els.referenceDrop, (file) => {
    acceptReference(file);
  });
  document.addEventListener('dragover', (event) => event.preventDefault());
  document.addEventListener('drop', (event) => event.preventDefault());
  window.addEventListener('paste', (event) => {
    const imageItem = [...(event.clipboardData?.items ?? [])].find((item) =>
      item.type.startsWith('image/'),
    );
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    event.preventDefault();
    acceptOriginal(namePastedFile(file));
  });

  els.originalImg.addEventListener('load', () => {
    state.previewWidth = els.originalImg.naturalWidth;
    state.previewHeight = els.originalImg.naturalHeight;
    setNaturalWidth(els.originalViewport, state.previewWidth);
    renderOriginalMeta();
  });
  els.zoom.addEventListener('change', () => {
    const selected = els.zoom.querySelector('input:checked');
    setZoom(selected ? selected.value : '1');
  });
  els.diffToggle.addEventListener('change', () => {
    updateDiff();
  });
  els.downloadButton.addEventListener('click', () => downloadSelected());
  els.cancelButton.addEventListener('click', () => cancelJob());
  els.clearReferenceButton.addEventListener('click', () => {
    clearReference();
    setStatus('已清除 TinyPNG 對照檔，這項比較回到待驗證。');
  });
  els.fixtureRow.addEventListener('click', (event) => {
    const button = event.target.closest('[data-fixture]');
    if (!button) return;
    loadFixture(button.dataset.fixture, button.dataset.name);
  });

  setZoom('1');
  renderReference();
  renderCandidates();
  renderDetail();
  setStatus('選擇一張 JPG、PNG 或 WebP。圖片只會留在這台瀏覽器。');

  async function acceptOriginal(file, extraNote = '') {
    if (!file) return;
    if (file.size === 0) {
      setStatus('檔案是空的。');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setStatus(`檔案超過 ${formatBytes(MAX_FILE_BYTES)}。驗證頁先不處理，這是暫時上限。`);
      return;
    }
    const buffer = await file.arrayBuffer();
    const format = detectImageFormat(buffer);
    if (!format) {
      setStatus('只接受 JPG、PNG、WebP。這個檔案的內容不是這三種格式。');
      return;
    }
    if (format.animated) {
      setStatus('這是動畫圖。驗證頁只處理單張靜態圖。');
      return;
    }

    const hadReference = Boolean(state.reference);
    resetJob();
    state.originalFile = file;
    state.originalUrl = URL.createObjectURL(file);
    state.running = true;
    els.originalImg.src = state.originalUrl;
    els.originalImg.alt = `原圖：${file.name}`;
    els.originalImg.hidden = false;
    els.originalPlaceholder.hidden = true;
    els.cancelButton.disabled = false;
    renderOriginalMeta();
    const referenceNote = hadReference ? '已清除上一張的 TinyPNG 對照，請重新載入對應結果。' : '';
    setStatus(
      `正在壓縮 ${file.name}。${extraNote}${referenceNote}第一次會先下載這個格式的編碼器，耗時會比較長。`,
    );
    worker.postMessage({ type: 'start', jobId: state.jobId, buffer }, [buffer]);
  }

  async function acceptReference(file) {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const format = detectImageFormat(buffer);
      if (!format) throw new Error('對照檔不是 JPG、PNG 或 WebP。');
      if (format.animated) throw new Error('對照檔是動畫圖，無法比較。');
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(bitmap, 0, 0);
      const pixels = inspectPixels(context.getImageData(0, 0, bitmap.width, bitmap.height));
      bitmap.close();
      if (state.referenceUrl) URL.revokeObjectURL(state.referenceUrl);
      state.referenceUrl = URL.createObjectURL(file);
      state.reference = { file, format, bytes: file.size, pixels };
      renderReference();
      setStatus('已載入 TinyPNG 對照檔。請並排看邊緣、文字、漸層與透明區域，肉眼結論仍由你確認。');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '對照檔無法讀取。');
    }
  }

  async function loadFixture(path, name) {
    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error('測試圖載入失敗');
      const blob = await response.blob();
      await acceptOriginal(new File([blob], name, { type: 'image/png' }), '這是內建測試圖。');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '測試圖載入失敗');
    }
  }

  function resetJob() {
    state.jobId += 1;
    worker.postMessage({ type: 'cancel' });
    disposeQuantizer();
    if (state.originalUrl) URL.revokeObjectURL(state.originalUrl);
    for (const result of state.results.values()) {
      if (result.url) URL.revokeObjectURL(result.url);
    }
    state.originalUrl = '';
    state.originalFile = null;
    state.previewWidth = 0;
    state.previewHeight = 0;
    state.source = null;
    state.profiles = [];
    state.results = new Map();
    state.selectedId = '';
    state.activeProfileId = '';
    state.running = false;
    clearReference();
    els.originalImg.hidden = true;
    els.originalImg.removeAttribute('src');
    els.originalPlaceholder.hidden = false;
    els.cancelButton.disabled = true;
    els.diffToggle.checked = false;
    renderCandidates();
    renderDetail();
    showResult(null);
    renderOriginalMeta();
  }

  function cancelJob() {
    if (!state.running) return;
    state.jobId += 1;
    state.running = false;
    state.activeProfileId = '';
    worker.postMessage({ type: 'cancel' });
    disposeQuantizer();
    els.cancelButton.disabled = true;
    renderCandidates();
    setStatus('已取消。正在進行的這一組要等它結束才會完全停下，已完成的候選仍可查看。');
  }

  function clearReference() {
    if (state.referenceUrl) URL.revokeObjectURL(state.referenceUrl);
    state.referenceUrl = '';
    state.reference = null;
    renderReference();
  }

  function handleWorkerMessage(message) {
    if (message.type === 'need-quantize') {
      quantizeOnPage(message);
      return;
    }
    if (message.jobId !== state.jobId) return;

    if (message.type === 'rejected') {
      state.running = false;
      els.cancelButton.disabled = true;
      setStatus(message.message);
      return;
    }

    if (message.type === 'source') {
      state.source = message;
      state.profiles = message.profiles;
      renderOriginalMeta();
      renderCandidates();
      renderDetail();
      return;
    }

    if (message.type === 'progress') {
      state.activeProfileId = message.profileId;
      const profile = profileById(message.profileId);
      const index = state.profiles.findIndex((item) => item.id === message.profileId) + 1;
      setStatus(`正在編碼 ${profile?.title ?? '候選'}（${index} / ${state.profiles.length}）。`);
      renderCandidates();
      return;
    }

    if (message.type === 'result') {
      rememberResult(message);
      if (!state.selectedId) state.selectedId = message.profileId;
      renderCandidates();
      renderDetail();
      if (state.selectedId === message.profileId) showResult(state.results.get(message.profileId));
      return;
    }

    if (message.type === 'done') {
      state.running = false;
      state.activeProfileId = '';
      els.cancelButton.disabled = true;
      const failed = [...state.results.values()].filter((result) => !result.ok).length;
      const lead = failed
        ? `候選已跑完，${formatCount(failed)} 組失敗，其餘可以查看與下載。`
        : '候選已跑完。把縮放調到 200% 或 400%，檢查文字與透明邊緣。';
      const reference = state.reference
        ? 'TinyPNG 對照已載入，請直接並排看。'
        : 'TinyPNG 對照還沒有載入，目前標記為待驗證。';
      setStatus(`${lead}${reference}`);
    }
  }

  async function quantizeOnPage(message) {
    if (message.jobId !== state.jobId) {
      worker.postMessage({
        type: 'quantized',
        requestId: message.requestId,
        jobId: message.jobId,
        ok: false,
        message: '已取消',
      });
      return;
    }
    try {
      const instance = await getQuantizer();
      const imageData = new ImageData(
        new Uint8ClampedArray(message.pixels),
        message.width,
        message.height,
      );
      const result = await instance.quantizeImageData(imageData, message.options);
      if (message.jobId !== state.jobId) return;
      const png = result.pngBytes.slice().buffer;
      worker.postMessage(
        {
          type: 'quantized',
          requestId: message.requestId,
          jobId: message.jobId,
          ok: true,
          png,
          paletteLength: result.paletteLength,
          quality: result.quality,
        },
        [png],
      );
    } catch (error) {
      disposeQuantizer();
      if (message.jobId !== state.jobId) return;
      worker.postMessage({
        type: 'quantized',
        requestId: message.requestId,
        jobId: message.jobId,
        ok: false,
        message: error instanceof Error ? error.message : '色彩量化失敗',
      });
    }
  }

  async function getQuantizer() {
    if (!quantizer) {
      const module = await import('libimagequant-wasm');
      const LibImageQuant = module.default;
      quantizer = new LibImageQuant({
        operationTimeout: 120000,
        initTimeout: 30000,
      });
    }
    return quantizer;
  }

  function disposeQuantizer() {
    quantizer?.dispose();
    quantizer = null;
  }

  function rememberResult(message) {
    const profile = profileById(message.profileId);
    const previous = state.results.get(message.profileId);
    if (previous?.url) URL.revokeObjectURL(previous.url);
    const blob = message.ok ? new Blob([message.buffer], { type: message.mime }) : null;
    const stored = {
      ...message,
      title: profile?.title ?? message.profileId,
      summary: profile?.summary ?? '',
      licenseNote: profile?.licenseNote ?? '',
      lossy: profile?.lossy ?? false,
      blob,
      url: blob ? URL.createObjectURL(blob) : '',
    };
    delete stored.buffer;
    state.results.set(message.profileId, stored);
    if (state.activeProfileId === message.profileId) state.activeProfileId = '';
  }

  function renderOriginalMeta() {
    const file = state.originalFile;
    if (!file) {
      els.originalMeta.textContent = '尚未選擇圖片。';
      return;
    }
    const parts = [file.name, formatBytes(file.size)];
    if (state.source) {
      parts.push(state.source.formatLabel, `${state.source.width}×${state.source.height}`);
      parts.push(state.source.hasTransparency ? '有透明像素' : '沒有透明像素');
      if (state.source.bitDepth && state.source.bitDepth !== 8) {
        parts.push(`${state.source.bitDepth}-bit`);
      }
    }
    let text = parts.join(' · ');
    if (
      state.source &&
      state.previewWidth &&
      (state.previewWidth !== state.source.width || state.previewHeight !== state.source.height)
    ) {
      text += ` 預覽尺寸 ${state.previewWidth}×${state.previewHeight} 與解碼尺寸 ${state.source.width}×${state.source.height} 不一致。`;
    }
    els.originalMeta.textContent = text;
  }

  function renderReference() {
    const reference = state.reference;
    els.referenceFlag.textContent = reference ? '已載入，肉眼結論待確認' : '待驗證';
    els.referenceFlag.classList.toggle('is-loaded', Boolean(reference));
    els.clearReferenceButton.hidden = !reference;
    if (!reference) {
      els.referenceImg.hidden = true;
      els.referenceImg.removeAttribute('src');
      els.referencePlaceholder.hidden = false;
      els.referenceMeta.textContent = '還沒有對照檔。用 TinyPNG 壓好的同一張圖可以從這裡載入，頁面不會自己上傳。';
      return;
    }
    els.referenceImg.src = state.referenceUrl;
    els.referenceImg.alt = `TinyPNG 對照：${reference.file.name}`;
    els.referenceImg.hidden = false;
    els.referencePlaceholder.hidden = true;
    els.referenceImg.onload = () => setNaturalWidth(els.referenceViewport, els.referenceImg.naturalWidth);
    const sameSize =
      state.source &&
      reference.pixels.width === state.source.width &&
      reference.pixels.height === state.source.height;
    const sizeNote = state.source && !sameSize ? '尺寸與目前原圖不同，先不計算節省比例。' : '';
    els.referenceMeta.textContent = [
      reference.file.name,
      reference.format.label,
      `${reference.pixels.width}×${reference.pixels.height}`,
      formatByteCount(reference.bytes),
      sameSize ? formatSavings(state.source.bytes, reference.bytes) : '',
      reference.pixels.hasTransparency ? '有透明像素' : '沒有透明像素',
      sizeNote,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  function renderCandidates() {
    els.candidates.replaceChildren();
    if (state.profiles.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '上傳後會依原格式產生候選，不會把 PNG 轉成 JPEG。';
      els.candidates.append(empty);
      return;
    }

    for (const profile of state.profiles) {
      const result = state.results.get(profile.id);
      const card = document.createElement('div');
      card.className = 'candidate';
      if (profile.id === state.selectedId) card.classList.add('is-selected');

      const select = document.createElement('button');
      select.type = 'button';
      select.className = 'candidate-select';
      select.setAttribute('aria-pressed', String(profile.id === state.selectedId));
      const title = document.createElement('strong');
      title.textContent = profile.title;
      const summary = document.createElement('small');
      summary.textContent = profile.summary;
      const sourceBytes = state.source?.bytes ?? 0;
      const meta = document.createElement('span');
      meta.className = 'meta';
      meta.textContent = describeCandidate(result, profile.id, sourceBytes, state.activeProfileId);
      if (result?.ok && sourceBytes && result.bytes < sourceBytes) meta.classList.add('is-good');
      if (result && (!result.ok || (sourceBytes && result.bytes >= sourceBytes))) {
        meta.classList.add('is-bad');
      }
      select.append(title, summary, meta);
      select.addEventListener('click', () => {
        state.selectedId = profile.id;
        renderCandidates();
        renderDetail();
        showResult(result);
      });

      card.append(select);
      if (result?.ok) {
        const download = document.createElement('button');
        download.type = 'button';
        download.className = 'button secondary';
        download.textContent = '下載';
        download.addEventListener('click', () => downloadResult(result));
        card.append(download);
      }
      els.candidates.append(card);
    }
  }

  function renderDetail() {
    const result = state.results.get(state.selectedId);
    const profile = profileById(state.selectedId);
    els.detail.replaceChildren();
    els.downloadButton.disabled = !result?.ok;
    if (!profile) {
      const hint = document.createElement('p');
      hint.textContent = '選一個候選後，這裡會顯示尺寸、透明與節省數字。';
      els.detail.append(hint);
      return;
    }

    const heading = document.createElement('h3');
    heading.textContent = profile.title;
    const summary = document.createElement('p');
    summary.textContent = profile.summary;
    els.detail.append(heading, summary);

    if (!result) {
      const waiting = document.createElement('p');
      waiting.textContent = state.running ? '這個候選還沒開始，或正在排隊。' : '這個候選沒有結果。';
      els.detail.append(waiting);
      return;
    }
    if (!result.ok) {
      const error = document.createElement('p');
      error.className = 'warn';
      error.textContent = result.message || '編碼失敗';
      els.detail.append(error);
      return;
    }

    const list = document.createElement('dl');
    addFact(list, '格式', result.formatLabel);
    addFact(list, '尺寸', `${result.width}×${result.height}`);
    addFact(list, '編碼耗時', formatDuration(result.encodeMs));
    addFact(list, '原始大小', state.source ? formatByteCount(state.source.bytes) : '—');
    addFact(list, '結果大小', formatByteCount(result.bytes));
    addFact(list, '節省', state.source ? formatSavings(state.source.bytes, result.bytes) : '—');
    addFact(list, '透明背景', transparencySummary(state.source, result));
    if (result.diff?.sameSize) {
      const ratio = (result.diff.visibleDiff / result.diff.pixels) * 100;
      addFact(
        list,
        '可見差異',
        `${formatCount(result.diff.visibleDiff)} 像素（${percentFormat.format(ratio)}%，通道差至少 ${result.diff.threshold}）`,
      );
      addFact(list, '最大通道差', String(result.diff.maxDelta));
    }
    if (result.extra?.paletteLength) {
      addFact(list, '色數', formatCount(result.extra.paletteLength));
      addFact(list, '量化品質', formatQuantizerQuality(result.extra.quantizerQuality));
    }
    els.detail.append(list);

    if (profile.licenseNote) {
      const license = document.createElement('p');
      license.className = 'warn';
      license.textContent = profile.licenseNote;
      els.detail.append(license);
    }
    for (const note of result.notes ?? []) {
      const paragraph = document.createElement('p');
      paragraph.className = 'warn';
      paragraph.textContent = note;
      els.detail.append(paragraph);
    }
    const measurement = document.createElement('p');
    measurement.textContent = '像素數字是把壓縮結果再解碼後算出來的，用來檢查尺寸、格式與透明，不是肉眼畫質分數。';
    els.detail.append(measurement);
  }

  function showResult(result) {
    els.diffCanvas.hidden = true;
    if (!result?.url) {
      els.resultImg.hidden = true;
      els.resultImg.removeAttribute('src');
      els.resultPlaceholder.hidden = false;
      els.resultPlaceholder.textContent = state.running
        ? '正在壓縮，完成的候選會出現在這裡。'
        : '壓縮結果會顯示在這裡。';
      return;
    }
    els.resultPlaceholder.hidden = true;
    els.resultImg.hidden = false;
    els.resultImg.alt = `壓縮結果：${result.title}`;
    els.resultImg.src = result.url;
    els.resultImg.onload = () => {
      setNaturalWidth(els.resultViewport, els.resultImg.naturalWidth);
      if (els.diffToggle.checked) updateDiff();
    };
  }

  async function updateDiff() {
    const result = state.results.get(state.selectedId);
    if (!els.diffToggle.checked || !result?.blob || !state.originalFile) {
      els.diffCanvas.hidden = true;
      if (result?.url) els.resultImg.hidden = false;
      return;
    }
    const pixels = (state.source?.width ?? 0) * (state.source?.height ?? 0);
    if (pixels > DIFF_MAX_PIXELS) {
      els.diffToggle.checked = false;
      setStatus('這張圖超過 800 萬像素，先不產生差異圖。請直接把預覽放大來看。');
      return;
    }
    setStatus('正在計算差異圖。');
    const [originalBitmap, resultBitmap] = await Promise.all([
      createImageBitmap(state.originalFile),
      createImageBitmap(result.blob),
    ]);
    if (originalBitmap.width !== resultBitmap.width || originalBitmap.height !== resultBitmap.height) {
      originalBitmap.close();
      resultBitmap.close();
      els.diffToggle.checked = false;
      setStatus('原圖與結果的預覽尺寸不同，無法疊出差異圖。');
      return;
    }
    const canvas = els.diffCanvas;
    canvas.width = originalBitmap.width;
    canvas.height = originalBitmap.height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(originalBitmap, 0, 0);
    const left = context.getImageData(0, 0, canvas.width, canvas.height);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(resultBitmap, 0, 0);
    const right = context.getImageData(0, 0, canvas.width, canvas.height);
    const output = context.createImageData(canvas.width, canvas.height);
    for (let index = 0; index < left.data.length; index += 4) {
      const delta = Math.max(
        Math.abs(left.data[index] - right.data[index]),
        Math.abs(left.data[index + 1] - right.data[index + 1]),
        Math.abs(left.data[index + 2] - right.data[index + 2]),
        Math.abs(left.data[index + 3] - right.data[index + 3]),
      );
      if (delta >= 8) {
        output.data[index] = 159;
        output.data[index + 1] = 18;
        output.data[index + 2] = 57;
        output.data[index + 3] = 255;
      }
    }
    context.putImageData(output, 0, 0);
    originalBitmap.close();
    resultBitmap.close();
    setNaturalWidth(els.resultViewport, canvas.width);
    els.resultImg.hidden = true;
    canvas.hidden = false;
    setStatus('差異圖已標出通道差至少 8 的像素。其餘區域維持透明，方便對著棋盤格看。');
  }

  function downloadSelected() {
    const result = state.results.get(state.selectedId);
    if (result?.ok) downloadResult(result);
  }

  function downloadResult(result) {
    const filename = outputName(state.originalFile?.name ?? 'image', result.profileId, result.extension);
    downloadBlob(result.blob, filename);
  }

  function profileById(id) {
    return state.profiles.find((profile) => profile.id === id);
  }

  function setStatus(text) {
    els.status.textContent = text;
  }

  function setZoom(value) {
    els.root.dataset.zoom = value;
    els.root.style.setProperty('--zoom', value);
  }

  return () => worker.terminate();
}

function template() {
  return `
    <main class="lab" data-zoom="1">
      <header class="lab-header">
        <p class="eyebrow">Phase 0</p>
        <h1>壓縮技術驗證</h1>
        <p class="decision">${decisionSummary()}</p>
        <p class="lede">上傳後以原格式跑完候選參數，並排看原圖與結果。圖片只在這台瀏覽器處理，不會上傳。</p>
        <p><a href="/">回到裁切與轉檔</a></p>
      </header>
      <div class="panel-grid">
        <section class="panel">
          <h2>原圖</h2>
          <label class="drop" data-original-drop>
            <input data-original-input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" />
            <span><strong>拖曳、貼上或選擇圖片</strong>JPG、PNG、WebP 都可以</span>
          </label>
          <div class="fixture-row" data-fixtures>
            <button type="button" class="button secondary" data-fixture="${import.meta.env.BASE_URL}fixtures/logo.png" data-name="logo.png">透明 Logo</button>
            <button type="button" class="button secondary" data-fixture="${import.meta.env.BASE_URL}fixtures/ui.png" data-name="ui.png">UI 文字</button>
            <button type="button" class="button secondary" data-fixture="${import.meta.env.BASE_URL}fixtures/gradient.png" data-name="gradient.png">漸層</button>
          </div>
          <p class="file-meta" data-original-meta>尚未選擇圖片。</p>
        </section>
        <section class="panel">
          <h2>TinyPNG 對照</h2>
          <p class="flag" data-reference-flag>待驗證</p>
          <label class="drop" data-reference-drop>
            <input data-reference-input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" />
            <span><strong>載入你已經用 TinyPNG 壓好的檔</strong>沒有檔案時，這項維持待驗證</span>
          </label>
          <p class="file-meta" data-reference-meta>還沒有對照檔。用 TinyPNG 壓好的同一張圖可以從這裡載入，頁面不會自己上傳。</p>
          <button type="button" class="button secondary" data-clear-reference hidden>清除對照檔</button>
        </section>
      </div>
      <section class="compare">
        <div class="toolbar">
          <fieldset class="zoom" data-zoom-control>
            <legend>預覽縮放</legend>
            <label><input type="radio" name="zoom" value="1" checked /> 100%</label>
            <label><input type="radio" name="zoom" value="2" /> 200%</label>
            <label><input type="radio" name="zoom" value="4" /> 400%</label>
          </fieldset>
          <label class="check"><input data-diff type="checkbox" /> 顯示像素差異</label>
          <button type="button" class="button secondary" data-cancel disabled>取消</button>
        </div>
        <div class="stages">
          <figure class="stage">
            <figcaption>原圖</figcaption>
            <div class="viewport checkerboard" data-original-viewport>
              <p class="placeholder" data-original-placeholder>尚未選擇圖片</p>
              <img alt="" hidden data-original-img />
            </div>
          </figure>
          <figure class="stage">
            <figcaption>壓縮結果</figcaption>
            <div class="viewport checkerboard" data-result-viewport>
              <p class="placeholder" data-result-placeholder>壓縮結果會顯示在這裡。</p>
              <img alt="" hidden data-result-img />
              <canvas hidden data-diff-canvas></canvas>
            </div>
          </figure>
          <figure class="stage">
            <figcaption>TinyPNG</figcaption>
            <div class="viewport checkerboard" data-reference-viewport>
              <p class="placeholder" data-reference-placeholder>待驗證</p>
              <img alt="" hidden data-reference-img />
            </div>
          </figure>
        </div>
        <p class="status" role="status" data-status></p>
      </section>
      <section class="results">
        <h2>候選結果</h2>
        <div class="candidates" data-candidates></div>
        <div class="detail" data-detail></div>
        <div class="action-row">
          <button type="button" class="button" data-download disabled>下載這個結果</button>
        </div>
      </section>
      <section class="notes">
        <h2>怎麼看這頁</h2>
        <ul>
          <li>準備 Banner、產品照片、UI 截圖、透明 Logo、漸層、插畫，三種格式都試。內建圖只覆蓋 Logo、文字與漸層。</li>
          <li>縮放到 200% 或 400%，看文字邊緣、透明邊緣、漸層是否出現色帶。</li>
          <li>確認格式、尺寸與透明背景。節省比例用實際位元組計算。</li>
          <li>有 TinyPNG 結果就載入同一張的輸出。沒有時，右側維持待驗證。</li>
          <li>下載結果後，用系統預覽再看一次透明背景。棋盤格只存在於這個頁面。</li>
        </ul>
        <p>JPEG 會依 EXIF 方向轉正後再編碼。OxiPNG 用單執行緒。libimagequant 兩組使用速度 1，大圖會比較慢。首次耗時含引擎下載。</p>
        <p>引擎：MozJPEG（@jsquash/jpeg 1.6.0）、libwebp（@jsquash/webp 1.5.0）、OxiPNG（@jsquash/oxipng 2.3.0）、UPNG.js 2.1.0、libimagequant-wasm 0.5.0。PNG 量化授權尚未決定。</p>
      </section>
    </main>
  `;
}

function bind(root) {
  const query = (selector) => root.querySelector(selector);
  return {
    root: query('.lab'),
    originalInput: query('[data-original-input]'),
    originalDrop: query('[data-original-drop]'),
    originalMeta: query('[data-original-meta]'),
    originalImg: query('[data-original-img]'),
    originalPlaceholder: query('[data-original-placeholder]'),
    originalViewport: query('[data-original-viewport]'),
    referenceInput: query('[data-reference-input]'),
    referenceDrop: query('[data-reference-drop]'),
    referenceMeta: query('[data-reference-meta]'),
    referenceFlag: query('[data-reference-flag]'),
    referenceImg: query('[data-reference-img]'),
    referencePlaceholder: query('[data-reference-placeholder]'),
    referenceViewport: query('[data-reference-viewport]'),
    clearReferenceButton: query('[data-clear-reference]'),
    resultImg: query('[data-result-img]'),
    resultPlaceholder: query('[data-result-placeholder]'),
    resultViewport: query('[data-result-viewport]'),
    diffCanvas: query('[data-diff-canvas]'),
    fixtureRow: query('[data-fixtures]'),
    zoom: query('[data-zoom-control]'),
    diffToggle: query('[data-diff]'),
    cancelButton: query('[data-cancel]'),
    candidates: query('[data-candidates]'),
    detail: query('[data-detail]'),
    downloadButton: query('[data-download]'),
    status: query('[data-status]'),
  };
}

function bindFileInput(input, onFiles) {
  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    if (files.length) onFiles(files);
  });
}

function bindDrop(zone, onFile) {
  let depth = 0;
  zone.addEventListener('dragenter', (event) => {
    event.preventDefault();
    event.stopPropagation();
    depth += 1;
    zone.classList.add('is-hot');
  });
  zone.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  zone.addEventListener('dragleave', (event) => {
    event.stopPropagation();
    depth -= 1;
    if (depth <= 0) {
      depth = 0;
      zone.classList.remove('is-hot');
    }
  });
  zone.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    depth = 0;
    zone.classList.remove('is-hot');
    const files = [...(event.dataTransfer?.files ?? [])];
    if (files[0]) onFile(files[0], files);
  });
}

function describeCandidate(result, profileId, sourceBytes, activeProfileId) {
  if (result?.ok) {
    const savings = sourceBytes ? formatSavings(sourceBytes, result.bytes) : '完成';
    return `${savings} · ${formatDuration(result.encodeMs)}`;
  }
  if (result && !result.ok) return '失敗';
  if (activeProfileId === profileId) return '編碼中';
  return '等待';
}

function transparencySummary(source, result) {
  if (!result.diff?.sameSize) return '尺寸與原圖不同，沒有逐像素比較';
  if (!source?.hasTransparency) return '原圖沒有透明像素';
  const parts = [result.hasTransparency ? '結果仍有透明像素' : '結果沒有透明像素'];
  if (result.diff.alphaDiff === 0) parts.push('透明通道與原圖相同');
  else parts.push(`透明通道有 ${formatCount(result.diff.alphaDiff)} 個像素不同`);
  if (result.diff.hiddenRgbDiff > 0) {
    parts.push(`全透明像素的顏色有 ${formatCount(result.diff.hiddenRgbDiff)} 處不同`);
  }
  return parts.join('。');
}

function addFact(list, term, value) {
  const label = document.createElement('dt');
  label.textContent = term;
  const data = document.createElement('dd');
  data.textContent = value;
  list.append(label, data);
}

function formatQuantizerQuality(value) {
  if (!Number.isFinite(value)) return '—';
  const score = value <= 1 ? value * 100 : value;
  return `${score.toFixed(1)} / 100`;
}

function outputName(originalName, profileId, extension) {
  const stem = originalName.replace(/\.[^.\\/]+$/, '').replace(/[\\/]/g, '') || 'image';
  return `${stem}__${profileId}.${extension}`;
}

function namePastedFile(file) {
  if (file.name && file.name !== 'image.png') return file;
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type === 'image/webp' ? 'webp' : 'png';
  return new File([file], `貼上的圖片.${extension}`, { type: file.type || 'image/png' });
}

function setNaturalWidth(viewport, width) {
  viewport.style.setProperty('--natural-width', String(width || 320));
}
