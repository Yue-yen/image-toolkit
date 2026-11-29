import { imageDrop } from '../ui/empty-state.js';
import { formatBytes, formatSavings } from '../compression/display.js';
import { MAX_BATCH } from '../compression/limits.js';
import { buildZipBlob, zipEntries } from '../services/compress-zip.js';
import {
  addCompressFiles,
  clearCompressJobs,
  listCompressJobs,
  removeCompressJob,
  retryCompressJob,
  subscribeCompress,
} from '../services/compress-queue.js';
import { downloadBlob } from '../services/download.js';

export function mountCompress(workspace) {
  workspace.classList.add('image-editor');

  const { drop, input, empty } = imageDrop('compress');
  drop.dataset.drop = '';

  const toolbar = document.createElement('div');
  toolbar.className = 'compress-toolbar';
  const count = document.createElement('p');
  count.className = 'file-meta';
  count.dataset.count = '';
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'button secondary';
  clear.textContent = '清除全部';
  toolbar.append(count, clear);

  const status = document.createElement('p');
  status.className = 'status';
  status.dataset.status = '';
  status.setAttribute('role', 'status');

  const list = document.createElement('div');
  list.className = 'compress-list';
  list.dataset.jobs = '';

  const foot = document.createElement('div');
  foot.className = 'compress-foot';
  foot.dataset.foot = '';

  workspace.replaceChildren(drop, toolbar, list, foot, status);

  let phase = 'idle';
  let extra = '';
  let packing = false;

  const paint = () => {
    const jobs = listCompressJobs();
    const active = document.activeElement;
    const focusKey = focusKeyOf(active, list);
    count.textContent = `共 ${jobs.length} 張`;
    empty.hidden = jobs.length > 0;
    drop.classList.toggle('compress-drop-compact', jobs.length > 0);
    toolbar.hidden = list.hidden = jobs.length === 0;
    list.replaceChildren(...jobs.map(renderJob));
    foot.replaceChildren(...renderFoot(jobs, packing));
    foot.hidden = jobs.length === 0;
    restoreFocus(list, focusKey);
  };

  const announce = () => {
    const jobs = listCompressJobs();
    if (!jobs.length) {
      phase = 'idle';
      return;
    }
    const counts = countJobs(jobs);
    const busy = counts.queued + counts.running;
    if (busy) {
      phase = 'progress';
      const finished = counts.done + counts.kept + counts.failed;
      setStatus(status, `壓縮中。${finished} / ${jobs.length} 已有結果。${extra}`);
      return;
    }
    if (phase === 'progress' || phase === 'idle') {
      phase = 'done';
      setStatus(status, `${completionText(counts)}${extra}`);
    }
  };

  const unsubscribe = subscribeCompress(() => {
    paint();
    announce();
  });

  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    ingest(files);
  });
  const unbindDrop = bindDrop(drop, ingest);
  clear.addEventListener('click', () => {
    clearCompressJobs();
    extra = '';
    phase = 'idle';
    packing = false;
    setStatus(status, '已清空圖片，並取消進行中的壓縮。');
  });
  workspace.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || packing) return;
    const job = listCompressJobs().find((item) => item.id === button.dataset.id);
    if (button.dataset.action === 'zip') {
      await downloadZip();
      return;
    }
    if (!job) return;
    if (button.dataset.action === 'remove') {
      removeCompressJob(job.id);
      phase = 'message';
      setStatus(status, `已移除 ${job.name}。`);
      return;
    }
    if (button.dataset.action === 'retry') {
      retryCompressJob(job.id);
      return;
    }
    if (button.dataset.action === 'download') {
      const blob = outputBlob(job);
      if (!blob) return;
      downloadBlob(blob, job.name);
      phase = 'message';
      const kept = job.state === 'kept' ? '保留的原檔' : '壓縮結果';
      setStatus(status, `已交由瀏覽器下載${kept} ${job.name}。`);
    }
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

  return () => {
    unsubscribe();
    unbindDrop();
    workspace.classList.remove('image-editor');
    window.removeEventListener('paste', onPaste);
    document.removeEventListener('dragover', stopBrowserOpen);
    document.removeEventListener('drop', stopBrowserOpen);
  };

  function ingest(files) {
    if (!files.length) return;
    const { added, skipped } = addCompressFiles(files.map(namePastedFile));
    extra = skipped ? `一次最多 ${MAX_BATCH} 張，其餘 ${skipped} 張沒有加入。` : '';
    if (!added) {
      phase = 'message';
      setStatus(status, extra || '沒有加入新的圖片。');
    }
  }

  async function downloadZip() {
    const jobs = listCompressJobs();
    const counts = countJobs(jobs);
    if (counts.queued + counts.running > 0) return;
    const { entries, renamed } = zipEntries(jobs);
    if (!entries.length) return;
    packing = true;
    paint();
    phase = 'message';
    setStatus(status, '正在打包 ZIP。');
    try {
      const blob = await buildZipBlob(entries);
      downloadBlob(blob, '壓縮圖片.zip');
      const excluded = jobs.filter((job) => job.state === 'failed').map((job) => job.name);
      const renameNote = renamed ? '同名檔案已加上 _1、_2。' : '';
      const excludedNote = excluded.length ? `未納入：${excluded.join('、')}。` : '';
      setStatus(status, `已交由瀏覽器下載 ZIP，包含 ${entries.length} 個成功項目。${excludedNote}${renameNote}`);
    } catch {
      setStatus(status, 'ZIP 打包失敗，圖片仍留在列表，可改下載單張。');
    } finally {
      packing = false;
      paint();
    }
  }
}

function renderJob(job) {
  const row = document.createElement('article');
  row.className = `compress-row is-${job.state}`;
  row.dataset.id = job.id;
  if (job.state === 'queued' || job.state === 'running') row.setAttribute('aria-busy', 'true');

  const thumb = document.createElement('div');
  thumb.className = 'compress-thumb checkerboard';
  if (job.previewUrl) {
    const image = document.createElement('img');
    image.src = job.previewUrl;
    image.alt = `預覽：${job.name}`;
    thumb.append(image);
  } else {
    thumb.textContent = '無預覽';
  }

  const body = document.createElement('div');
  const name = document.createElement('h2');
  name.textContent = job.name;
  const meta = document.createElement('p');
  meta.className = 'file-meta';
  meta.textContent = metaText(job);
  const detail = document.createElement('p');
  detail.className = 'compress-detail';
  detail.textContent = detailText(job);
  const actions = document.createElement('div');
  actions.className = 'compress-actions';
  if (job.state === 'done' || job.state === 'kept') actions.append(jobButton('download', job, '下載'));
  if (job.state === 'failed') actions.append(jobButton('retry', job, '重試'));
  actions.append(jobButton('remove', job, '移除', true));
  const result = document.createElement('div');
  result.className = 'compress-result';
  result.append(detail);
  if (job.state === 'done' || job.state === 'kept') {
    const sizes = document.createElement('p');
    sizes.className = 'file-meta';
    sizes.textContent = `${formatBytes(job.bytes)} → ${formatBytes(job.state === 'kept' ? job.bytes : job.resultBytes)}`;
    result.append(sizes);
  }
  body.append(name, meta);
  row.append(thumb, body, result, actions);
  return row;
}

function renderFoot(jobs, packing) {
  const counts = countJobs(jobs);
  const summary = document.createElement('div');
  const heading = document.createElement('p');
  heading.textContent = `完成 ${counts.done} 張 · 保留原檔 ${counts.kept} 張 · 失敗 ${counts.failed} 張`;
  const saved = document.createElement('p');
  saved.textContent = `總共節省 ${formatBytes(savedBytes(jobs))}`;
  saved.className = 'compress-saved';
  summary.append(saved, heading);
  const failed = jobs.filter((job) => job.state === 'failed');
  if (failed.length) {
    const excluded = document.createElement('p');
    excluded.id = 'zip-excluded';
    excluded.className = 'compress-excluded';
    excluded.textContent = `未納入 ZIP：${failed.map((job) => job.name).join('、')}`;
    summary.append(excluded);
  }

  const zip = document.createElement('button');
  zip.type = 'button';
  zip.className = 'button';
  zip.dataset.action = 'zip';
  zip.textContent = packing ? '正在打包…' : '全部下載 ZIP';
  const busy = counts.queued + counts.running > 0;
  const ready = counts.done + counts.kept > 0;
  zip.disabled = packing || busy || !ready;
  if (failed.length) zip.setAttribute('aria-describedby', 'zip-excluded');
  return [summary, zip];
}

function jobButton(action, job, label, secondary = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = secondary ? 'button secondary' : 'button';
  button.dataset.action = action;
  button.dataset.id = job.id;
  button.textContent = label;
  button.setAttribute('aria-label', `${label} ${job.name}`);
  return button;
}

function metaText(job) {
  const dimensions = job.width && job.height ? `${job.width}×${job.height}` : '';
  const size = job.state !== 'done' && job.state !== 'kept' && job.bytes ? formatBytes(job.bytes) : '';
  return [job.formatLabel, dimensions, size].filter(Boolean).join(' · ');
}

function detailText(job) {
  if (job.state === 'queued') return '等待中';
  if (job.state === 'running') return '壓縮中';
  if (job.state === 'failed') return `失敗：${job.message}`;
  if (job.state === 'kept') return '保留原檔';
  return formatSavings(job.bytes, job.resultBytes);
}

function outputBlob(job) {
  if (job.state === 'kept') return job.file;
  if (job.state === 'done') return job.resultBlob;
  return null;
}

function countJobs(jobs) {
  const counts = { queued: 0, running: 0, done: 0, kept: 0, failed: 0 };
  for (const job of jobs) counts[job.state] += 1;
  return counts;
}

function savedBytes(jobs) {
  return jobs.reduce((total, job) => {
    if (job.state !== 'done' && job.state !== 'kept') return total;
    return total + (job.bytes - job.resultBytes);
  }, 0);
}

function completionText(counts) {
  return `壓縮完成。完成 ${counts.done} 張，保留原檔 ${counts.kept} 張，失敗 ${counts.failed} 張。`;
}

function setStatus(status, text) {
  status.textContent = text;
}

function focusKeyOf(active, list) {
  if (!active || !list.contains(active)) return '';
  if (!active.dataset.action) return '';
  return `${active.dataset.action}:${active.dataset.id ?? ''}`;
}

function restoreFocus(list, key) {
  if (!key) return;
  const [action, id] = key.split(':');
  const selector = `[data-action="${CSS.escape(action)}"][data-id="${CSS.escape(id)}"]`;
  list.querySelector(selector)?.focus();
}

function bindDrop(zone, onFiles) {
  let depth = 0;
  const onEnter = (event) => {
    event.preventDefault();
    event.stopPropagation();
    depth += 1;
    zone.classList.add('is-hot');
  };
  const onOver = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const onLeave = (event) => {
    event.stopPropagation();
    depth -= 1;
    if (depth <= 0) {
      depth = 0;
      zone.classList.remove('is-hot');
    }
  };
  const onDrop = (event) => {
    event.preventDefault();
    event.stopPropagation();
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
