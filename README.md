# PicMogu

**你的圖片處理小幫手。** Your little image toolkit.

繁體中文的圖片處理工具，所有圖片都在瀏覽器本機處理，無需登入或將檔案傳到伺服器。

## 功能與特色

- **裁切與轉檔** `/resize` — 裁切、縮放、旋轉、翻轉與轉檔，支援單張及批次。
- **畫布擴展** `/expand` — 在原圖四周增加畫布，保留原圖尺寸。
- **圖片壓縮** `/compress` — 批次壓縮 JPG、PNG、WebP。若結果沒有更小，保留原檔。
- **Favicon** `/favicon` — 將單張圖片裁成正方形，輸出 PNG 或 ICO。
- 支援拖曳、貼上、選檔與批次 ZIP 下載。介面適應桌機與手機。

## 使用工具

Vite、原生 JavaScript、CSS、Canvas API、Web Workers、Cropper.js、jSquash、UPNG.js、JSZip、Playwright。

## 本機開啟

需要 Node.js 20.19+（20.x）或 22.12+。在專案根目錄執行：

```sh
npm ci
npm run dev
```

開啟終端機顯示的網址，預設為 [localhost:5173](http://localhost:5173)。正式建置使用 `npm run build`，輸出到 `dist/`。

## 測試

首次執行先安裝 Chromium，之後執行 `npm test` 即可。

```sh
npx playwright install chromium
npm test
```

測試涵蓋四個工具的實際匯出，包含尺寸、透明度與批次 ZIP。詳見[驗收說明](docs/phase-6.md)。

## GitHub Pages

在 repo 的 **Settings → Pages → Source** 選 **GitHub Actions**。推送到 `master` 後，工作流程會建置並發布到 [PicMogu](https://yue-yen.github.io/image-toolkit/)。

© 2026 yen-wen
