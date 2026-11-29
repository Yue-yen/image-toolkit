const numberFormat = new Intl.NumberFormat('zh-Hant');
const percentFormat = new Intl.NumberFormat('zh-Hant', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${numberFormat.format(bytes)} B`;
  if (bytes < 1024 * 1024) return `${percentFormat.format(bytes / 1024)} KB`;
  return `${percentFormat.format(bytes / (1024 * 1024))} MB`;
}

export function formatByteCount(bytes) {
  return `${formatBytes(bytes)}（${numberFormat.format(bytes)} bytes）`;
}

export function formatDuration(milliseconds) {
  return `${numberFormat.format(Math.round(milliseconds))} ms`;
}

export function savingsPercent(originalBytes, resultBytes) {
  if (!originalBytes) return 0;
  return ((originalBytes - resultBytes) / originalBytes) * 100;
}

export function formatSavings(originalBytes, resultBytes) {
  const percent = savingsPercent(originalBytes, resultBytes);
  if (resultBytes >= originalBytes) {
    return `未變小（${percentFormat.format(percent)}%）`;
  }
  return `省 ${percentFormat.format(percent)}%`;
}

export function formatCount(value) {
  return numberFormat.format(value);
}
