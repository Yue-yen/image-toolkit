import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';

const crcTable = new Uint32Array(256);
for (let index = 0; index < 256; index += 1) {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  crcTable[index] = value >>> 0;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeBuffer = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])));
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    raw[row] = 0;
    rgba.copy(raw, row + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function createSurface(width, height) {
  const data = Buffer.alloc(width * height * 4);
  return {
    data,
    set(x, y, red, green, blue, alpha) {
      if (x < 0 || y < 0 || x >= width || y >= height) return;
      const index = (y * width + x) * 4;
      data[index] = red;
      data[index + 1] = green;
      data[index + 2] = blue;
      data[index + 3] = alpha;
    },
    fill(red, green, blue, alpha) {
      for (let index = 0; index < data.length; index += 4) {
        data[index] = red;
        data[index + 1] = green;
        data[index + 2] = blue;
        data[index + 3] = alpha;
      }
    },
  };
}

function fillCircle(surface, cx, cy, radius, red, green, blue, alpha) {
  const minX = Math.floor(cx - radius - 1);
  const maxX = Math.ceil(cx + radius + 1);
  const minY = Math.floor(cy - radius - 1);
  const maxY = Math.ceil(cy + radius + 1);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (distance <= radius) {
        const coverage = Math.max(0, Math.min(1, radius + 0.5 - distance));
        surface.set(x, y, red, green, blue, Math.round(alpha * coverage));
      }
    }
  }
}

const glyphs = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  g: ['00000', '01111', '10001', '10001', '01111', '00001', '11110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  p: ['00000', '11110', '10001', '10001', '11110', '10000', '10000'],
  x: ['00000', '10001', '01010', '00100', '01010', '10001', '00000'],
};

function drawText(surface, text, x, y, scale, color) {
  let cursor = x;
  for (const character of text) {
    const glyph = glyphs[character];
    if (!glyph) {
      cursor += 4 * scale;
      continue;
    }
    glyph.forEach((row, rowIndex) => {
      [...row].forEach((pixel, columnIndex) => {
        if (pixel !== '1') return;
        for (let sy = 0; sy < scale; sy += 1) {
          for (let sx = 0; sx < scale; sx += 1) {
            surface.set(cursor + columnIndex * scale + sx, y + rowIndex * scale + sy, ...color);
          }
        }
      });
    });
    cursor += 6 * scale;
  }
}

function logo() {
  const surface = createSurface(160, 160);
  fillCircle(surface, 78, 84, 52, 28, 36, 48, 90);
  fillCircle(surface, 74, 78, 48, 12, 107, 77, 255);
  fillCircle(surface, 74, 78, 18, 0, 0, 0, 0);
  return encodePng(160, 160, surface.data);
}

function gradient() {
  const width = 360;
  const height = 200;
  const surface = createSurface(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const red = Math.round((x / (width - 1)) * 255);
      const green = Math.round((y / (height - 1)) * 210);
      const blue = Math.round(255 - (x / (width - 1)) * 140);
      const alpha = x > width * 0.72 ? Math.round(255 * (1 - (x - width * 0.72) / (width * 0.28))) : 255;
      surface.set(x, y, red, green, blue, alpha);
    }
  }
  return encodePng(width, height, surface.data);
}

function uiSample() {
  const surface = createSurface(480, 220);
  surface.fill(244, 246, 248, 255);
  for (let y = 0; y < 220; y += 1) {
    for (let x = 0; x < 72; x += 1) surface.set(x, y, 31, 41, 51, 255);
  }
  for (let y = 28; y < 168; y += 1) {
    for (let x = 96; x < 448; x += 1) surface.set(x, y, 255, 255, 255, 255);
  }
  for (let y = 128; y < 156; y += 1) {
    for (let x = 116; x < 210; x += 1) surface.set(x, y, 12, 107, 77, 255);
  }
  drawText(surface, 'Ag', 116, 48, 4, [28, 36, 48, 255]);
  drawText(surface, '16px', 124, 136, 2, [255, 255, 255, 255]);
  return encodePng(480, 220, surface.data);
}

const directory = new URL('../public/fixtures/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('logo.png', directory), logo());
await writeFile(new URL('gradient.png', directory), gradient());
await writeFile(new URL('ui.png', directory), uiSample());
console.log('fixtures written');
