import { compressBuffer } from '../compression/compress-buffer.js';

self.onmessage = (event) => {
  const { jobId, buffer } = event.data ?? {};
  compressBuffer(buffer)
    .then((result) => {
      const copy = result.bytes.slice();
      self.postMessage(
        {
          type: 'result',
          jobId,
          ok: true,
          width: result.width,
          height: result.height,
          mime: result.mime,
          formatLabel: result.formatLabel,
          buffer: copy.buffer,
        },
        [copy.buffer],
      );
    })
    .catch((error) => {
      self.postMessage({
        type: 'result',
        jobId,
        ok: false,
        message: error instanceof Error ? error.message : '壓縮失敗',
      });
    });
};
