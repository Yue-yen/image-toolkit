import { formatBytes } from '../compression/display.js';
import { detectImageFormat } from '../compression/format.js';
import { MAX_BATCH, MAX_FILE_BYTES, MAX_PIXELS } from '../compression/limits.js';

const CONCURRENCY = 2;
const JOB_TIMEOUT_MS = 120000;

const jobs = [];
const pendingIds = [];
const listeners = new Set();
const idleWorkers = [];
let running = 0;
let session = 0;

export function listCompressJobs() {
  return jobs.map((job) => ({ ...job }));
}

export function subscribeCompress(listener) {
  listeners.add(listener);
  listener();
  return () => listeners.delete(listener);
}

export function addCompressFiles(files) {
  const room = Math.max(0, MAX_BATCH - jobs.length);
  const accepted = [...files].slice(0, room);
  for (const file of accepted) {
    const job = createJob(file);
    jobs.push(job);
    pendingIds.push(job.id);
  }
  emit();
  kick();
  return { added: accepted.length, skipped: files.length - accepted.length };
}

export function retryCompressJob(id) {
  const job = jobs.find((item) => item.id === id);
  if (!job || job.state !== 'failed') return;
  job.generation += 1;
  job.state = 'queued';
  job.message = '';
  job.resultBlob = null;
  job.resultBytes = null;
  pendingIds.push(job.id);
  emit();
  kick();
}

export function removeCompressJob(id) {
  const index = jobs.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const [job] = jobs.splice(index, 1);
  job.generation += 1;
  revokePreview(job);
  emit();
  return job;
}

export function clearCompressJobs() {
  session += 1;
  for (const job of jobs) {
    job.generation += 1;
    revokePreview(job);
  }
  jobs.length = 0;
  pendingIds.length = 0;
  for (const worker of idleWorkers) worker.terminate();
  idleWorkers.length = 0;
  emit();
}

function createJob(file) {
  return {
    id: crypto.randomUUID(),
    generation: 1,
    file,
    name: file?.name || '未命名檔案',
    bytes: file?.size || 0,
    state: 'queued',
    formatLabel: '',
    mime: '',
    width: 0,
    height: 0,
    previewUrl: '',
    resultBytes: null,
    resultBlob: null,
    message: '',
  };
}

function kick() {
  while (running < CONCURRENCY && pendingIds.length) {
    const id = pendingIds.shift();
    const job = jobs.find((item) => item.id === id && item.state === 'queued');
    if (!job) continue;
    running += 1;
    processJob(job).finally(() => {
      running -= 1;
      kick();
    });
  }
}

async function processJob(job) {
  const sessionId = session;
  const generation = job.generation;
  job.state = 'running';
  emit();

  let worker = null;
  let reusable = true;
  try {
    const buffer = await job.file.arrayBuffer();
    if (!stillCurrent(job, generation, sessionId)) return;
    const problem = await inspect(job, buffer);
    if (!stillCurrent(job, generation, sessionId)) return;
    if (problem) {
      fail(job, generation, sessionId, problem);
      return;
    }
    if (!stillCurrent(job, generation, sessionId)) return;
    worker = borrowWorker();
    const result = await runWorker(worker, job.id, buffer);
    if (!stillCurrent(job, generation, sessionId)) {
      reusable = false;
      return;
    }
    if (!result.ok) {
      fail(job, generation, sessionId, result.message || '壓縮失敗');
      return;
    }
    if (result.width !== job.width || result.height !== job.height) {
      fail(job, generation, sessionId, '壓縮後尺寸與預覽不同。');
      return;
    }

    const encoded = new Uint8Array(result.buffer);
    if (encoded.byteLength === 0 || encoded.byteLength >= job.bytes) {
      job.state = 'kept';
      job.resultBytes = job.bytes;
      job.resultBlob = null;
      job.message = '結果沒有比原檔小，已保留原檔。';
    } else {
      job.state = 'done';
      job.resultBytes = encoded.byteLength;
      job.resultBlob = new Blob([encoded], { type: result.mime || job.mime });
      job.message = '';
    }
    emit();
  } catch (error) {
    reusable = false;
    if (stillCurrent(job, generation, sessionId)) {
      fail(job, generation, sessionId, error instanceof Error ? error.message : '壓縮失敗');
    }
  } finally {
    if (worker) releaseWorker(worker, reusable && session === sessionId);
  }
}

async function inspect(job, buffer) {
  if (!job.file || job.file.size === 0) return '是空的。';
  if (job.file.size > MAX_FILE_BYTES) return `超過 ${formatBytes(MAX_FILE_BYTES)}。這是暫時上限。`;

  const format = detectImageFormat(buffer);
  if (!format) return '不是 JPG、PNG 或 WebP。';
  if (format.animated) return '是動畫圖，目前只接受靜態圖。';

  let bitmap;
  try {
    bitmap = await createImageBitmap(job.file);
  } catch {
    return '無法解碼，可能已損壞。';
  }
  const width = bitmap.width;
  const height = bitmap.height;
  bitmap.close();
  if (width < 1 || height < 1) return '解碼後的尺寸無效。';
  if (width * height > MAX_PIXELS) {
    return `超過 ${MAX_PIXELS.toLocaleString('zh-Hant')} 像素。這是暫時上限。`;
  }

  job.width = width;
  job.height = height;
  job.formatLabel = format.label;
  job.mime = format.mime;
  if (!job.previewUrl) job.previewUrl = URL.createObjectURL(job.file);
  emit();
  return '';
}

function fail(job, generation, sessionId, message) {
  if (!stillCurrent(job, generation, sessionId)) return;
  job.state = 'failed';
  job.resultBlob = null;
  job.resultBytes = null;
  job.message = message;
  emit();
}

function stillCurrent(job, generation, sessionId) {
  return session === sessionId && job.generation === generation && jobs.includes(job);
}

function borrowWorker() {
  return (
    idleWorkers.pop() ??
    new Worker(new URL('../workers/compress.worker.js', import.meta.url), { type: 'module' })
  );
}

function releaseWorker(worker, reusable) {
  if (!reusable) {
    worker.terminate();
    return;
  }
  idleWorkers.push(worker);
}

function runWorker(worker, jobId, buffer) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      reject(new Error('壓縮逾時。可改用較小的圖再試。'));
    }, JOB_TIMEOUT_MS);
    const finish = (callback, value) => {
      clearTimeout(timer);
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
      callback(value);
    };
    const onMessage = (event) => {
      if (event.data?.jobId !== jobId) return;
      finish(resolve, event.data);
    };
    const onError = () => finish(reject, new Error('壓縮程序中斷。'));
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage({ type: 'compress', jobId, buffer }, [buffer]);
  });
}

function revokePreview(job) {
  if (!job.previewUrl) return;
  URL.revokeObjectURL(job.previewUrl);
  job.previewUrl = '';
}

function emit() {
  for (const listener of listeners) listener();
}
