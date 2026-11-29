export function drawPlan(source, plan, target = document.createElement('canvas')) {
  target.width = plan.width;
  target.height = plan.height;
  const ctx = target.getContext('2d', { willReadFrequently: true });
  const scaled = plan.draw.sw !== plan.draw.dw || plan.draw.sh !== plan.draw.dh;
  ctx.imageSmoothingEnabled = scaled;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, plan.width, plan.height);
  if (plan.background.color) {
    ctx.fillStyle = plan.background.color;
    ctx.fillRect(0, 0, plan.width, plan.height);
  }
  ctx.drawImage(
    source,
    plan.draw.sx,
    plan.draw.sy,
    plan.draw.sw,
    plan.draw.sh,
    plan.draw.dx,
    plan.draw.dy,
    plan.draw.dw,
    plan.draw.dh,
  );
  return target;
}

export function rotateQuarter(source) {
  return mapPixels(rasterize(source), source.height, source.width, (x, y, _width, height) => [height - 1 - y, x]);
}

export function flipAxis(source, axis) {
  const width = source.width;
  const height = source.height;
  const map = axis === 'x' ? (x, y) => [width - 1 - x, y] : (x, y) => [x, height - 1 - y];
  return mapPixels(rasterize(source), width, height, map);
}

function rasterize(source) {
  if (source instanceof HTMLCanvasElement && source.getContext('2d')) return source;
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0);
  return canvas;
}

function mapPixels(source, destWidth, destHeight, map) {
  const src = source.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, source.width, source.height).data;
  const dest = document.createElement('canvas');
  dest.width = destWidth;
  dest.height = destHeight;
  const ctx = dest.getContext('2d');
  const image = ctx.createImageData(destWidth, destHeight);
  const out = image.data;
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      const [dx, dy] = map(x, y, source.width, source.height);
      const from = (y * source.width + x) * 4;
      const to = (dy * destWidth + dx) * 4;
      out[to] = src[from];
      out[to + 1] = src[from + 1];
      out[to + 2] = src[from + 2];
      out[to + 3] = src[from + 3];
    }
  }
  ctx.putImageData(image, 0, 0);
  return dest;
}
