import { runJob } from '../compression/run.js';

let token = 0;
let requestSerial = 0;
const pending = new Map();

self.onmessage = (event) => {
  const message = event.data;
  if (message.type === 'cancel') {
    token += 1;
    rejectPending(new Error('已取消'));
    return;
  }
  if (message.type === 'quantized') {
    settleQuantize(message);
    return;
  }
  if (message.type !== 'start') return;

  token += 1;
  const currentToken = token;
  rejectPending(new Error('已取消'));
  runJob({
    buffer: message.buffer,
    jobId: message.jobId,
    post: (payload, transfer) => self.postMessage(payload, transfer ?? []),
    requestQuantize: (imageData, options) => requestQuantize(imageData, options, message.jobId),
    isCurrent: () => currentToken === token,
  }).catch((error) => {
    if (currentToken !== token) return;
    self.postMessage({
      type: 'rejected',
      jobId: message.jobId,
      message: error instanceof Error ? error.message : '壓縮失敗',
    });
  });
};

function requestQuantize(imageData, options, jobId) {
  const requestId = ++requestSerial;
  const pixels = new Uint8Array(imageData.data);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (!pending.has(requestId)) return;
      pending.delete(requestId);
      reject(new Error('色彩量化沒有回應'));
    }, 130000);
    pending.set(requestId, {
      resolve,
      reject,
      timer,
    });
    self.postMessage(
      {
        type: 'need-quantize',
        requestId,
        jobId,
        width: imageData.width,
        height: imageData.height,
        options,
        pixels: pixels.buffer,
      },
      [pixels.buffer],
    );
  });
}

function settleQuantize(message) {
  const waiter = pending.get(message.requestId);
  if (!waiter) return;
  clearTimeout(waiter.timer);
  pending.delete(message.requestId);
  if (message.ok) waiter.resolve(message);
  else waiter.reject(new Error(message.message || '色彩量化失敗'));
}

function rejectPending(error) {
  for (const waiter of pending.values()) {
    clearTimeout(waiter.timer);
    waiter.reject(error);
  }
  pending.clear();
}
