import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import UPNG from 'upng-js';

function makePng(width, height) {
  const pixels = new Uint8Array(width * height * 4);
  for (let y = Math.floor(height / 4); y < height / 2; y += 1) {
    for (let x = Math.floor(width / 4); x < width / 2; x += 1) {
      pixels.set([230, 172, 112, 255], (y * width + x) * 4);
    }
  }
  return Buffer.from(UPNG.encode([pixels.buffer], width, height, 0));
}

async function upload(page, files) {
  await page.locator('input[type=file]').setInputFiles(files.map(([name, buffer]) => ({
    name,
    mimeType: 'image/png',
    buffer,
  })));
}

async function download(page, button) {
  const [file] = await Promise.all([page.waitForEvent('download'), button.click()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

function pngInfo(bytes) {
  const png = UPNG.decode(Uint8Array.from(bytes).buffer);
  return { width: png.width, height: png.height, pixels: new Uint8Array(UPNG.toRGBA8(png)[0]) };
}

function pixelAt(png, x, y) {
  const offset = (y * png.width + x) * 4;
  return [...png.pixels.subarray(offset, offset + 4)];
}

test('Resize 更新 1:1 單邊尺寸並匯出 800 × 800', async ({ page }) => {
  await page.goto('/resize');
  await upload(page, [['square.png', makePng(1600, 1600)]]);
  await expect(page.locator('.cropper-container')).toBeVisible();
  await page.getByText('1:1', { exact: true }).click();
  await page.getByText('自訂尺寸', { exact: true }).click();

  const width = page.getByRole('spinbutton', { name: '寬度', exact: true });
  await expect(page.getByRole('spinbutton', { name: '高度', exact: true })).toBeHidden();
  await width.fill('1200');
  await expect(page.locator('[data-output]')).toContainText('1200×1200');
  await width.fill('800');
  await expect(page.locator('[data-output]')).toContainText('800×800');

  const { bytes } = await download(page, page.getByRole('button', { name: '下載圖片' }));
  expect(pngInfo(bytes)).toMatchObject({ width: 800, height: 800 });
});

test('Expand 置中擴展畫布，保留原圖像素與透明留白', async ({ page }) => {
  await page.goto('/expand');
  const original = makePng(800, 600);
  await upload(page, [['landscape.png', original]]);
  await page.getByText('比例', { exact: true }).click();
  await page.getByText('1:1', { exact: true }).click();
  await expect(page.locator('[data-output]')).toContainText('畫布 800×800');

  const { bytes } = await download(page, page.getByRole('button', { name: '下載圖片' }));
  const result = pngInfo(bytes);
  const source = pngInfo(original);
  expect(result).toMatchObject({ width: 800, height: 800 });
  expect(pixelAt(result, 0, 0)[3]).toBe(0);
  for (let y = 0; y < source.height; y += 1) {
    const from = y * source.width * 4;
    const to = (y + 100) * result.width * 4;
    expect(result.pixels.subarray(to, to + 3200)).toEqual(source.pixels.subarray(from, from + 3200));
  }
});

test('Compress 縮小透明真彩 PNG，ZIP 保留同名結果並排除壞檔', async ({ page }) => {
  await page.goto('/compress');
  // Canvas 重新輸出品牌底圖，產生可重複的真彩透明 PNG，不依賴 Downloads。
  const truecolor = Buffer.from(await page.evaluate(async () => {
    const image = await createImageBitmap(await fetch('/images/brand/pattern.png').then(response => response.blob()));
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    image.close();
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  }));
  await upload(page, [['pattern.png', truecolor], ['pattern.png', truecolor], ['broken.png', Buffer.from('broken')]]);
  await expect(page.getByRole('button', { name: '下載 pattern.png' })).toHaveCount(2);
  await expect(page.locator('.compress-row.is-failed')).toContainText('broken.png');

  const { bytes } = await download(page, page.getByRole('button', { name: '全部下載 ZIP' }));
  const zip = await JSZip.loadAsync(bytes);
  expect(Object.keys(zip.files).sort()).toEqual(['pattern.png', 'pattern_1.png']);
  const source = pngInfo(truecolor);
  for (const entry of Object.values(zip.files)) {
    const output = await entry.async('nodebuffer');
    expect(output.length).toBeLessThan(truecolor.length * 0.65);
    const result = pngInfo(output);
    expect(result).toMatchObject({ width: source.width, height: source.height });
    let lostTransparency = false;
    for (let i = 3; i < source.pixels.length; i += 4) {
      if (source.pixels[i] === 0 && result.pixels[i] !== 0) lostTransparency = true;
    }
    expect(lostTransparency).toBe(false);
  }
});

test('Favicon 匯出帶透明背景的 32 px PNG 與單尺寸 ICO', async ({ page }) => {
  await page.goto('/favicon');
  await upload(page, [['icon.png', makePng(128, 128)]]);
  await expect(page.locator('.cropper-container')).toBeVisible();
  const button = page.getByRole('button', { name: '下載圖示' });

  const png = await download(page, button);
  expect(png.name).toMatch(/\.png$/);
  expect(pngInfo(png.bytes)).toMatchObject({ width: 32, height: 32 });
  expect(pixelAt(pngInfo(png.bytes), 0, 0)[3]).toBe(0);

  await page.getByText('ICO', { exact: true }).click();
  const ico = await download(page, button);
  expect(ico.name).toMatch(/\.ico$/);
  expect(ico.bytes.readUInt16LE(2)).toBe(1);
  expect(ico.bytes.readUInt16LE(4)).toBe(1);
  expect([...ico.bytes.subarray(6, 8)]).toEqual([32, 32]);
  const offset = ico.bytes.readUInt32LE(18);
  expect(ico.bytes.readUInt32LE(14)).toBe(ico.bytes.length - offset);
  const embeddedPng = pngInfo(ico.bytes.subarray(offset));
  expect(embeddedPng).toMatchObject({ width: 32, height: 32 });
  expect(pixelAt(embeddedPng, 0, 0)[3]).toBe(0);
});
