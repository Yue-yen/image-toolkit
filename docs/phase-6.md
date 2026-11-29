# Phase 6 驗收與部署

## 本機驗收

在專案根目錄執行：

```sh
npm ci
npm run build
npm run preview
```

使用終端機顯示的網址（預設 `http://localhost:4173`），分別直接開啟 `/`、`/resize`、`/expand`、`/compress`、`/favicon`。

## 自動回歸測試

首次執行先安裝 Playwright 的 Chromium。之後執行 `npm test` 即可。

```sh
npm ci
npx playwright install chromium
npm test
```

若已安裝 Google Chrome，可改用 `IMAGE_TOOLKIT_TEST_CHANNEL=chrome npm test`。測試會建置專案、啟動獨立的本機預覽，並在執行完畢後關閉。測試讀取實際下載的 PNG、ICO 與 ZIP，驗證尺寸、透明度、畫布位置、壓縮結果與同名檔處理。案例位於 `tests/export.spec.js`。

人工驗收時，依序在 Safari 與手機實機檢查裁切及定位拖曳、真實剪貼簿貼上、單張與 ZIP 下載。用日常照片和透明插畫，在正常大小並排檢視壓縮畫質。

## 已驗證

使用正式建置、一般靜態檔案伺服器與 Chrome 無頭模式。測試圖片由瀏覽器 Canvas 產生，包含透明 PNG、JPEG、WebP 和損壞檔案。

| 驗收範圍 | 實測結果 |
|---|---|
| 路由與版面 | 首頁及四個工具路徑均回傳 HTTP 200 並載入對應頁面。1440、390、320 px 視窗寬度下，初始畫面沒有橫向溢出。390 px 下，有圖片的四個工作區亦沒有橫向溢出。 |
| Resize | 4000×3000 圖片以 16:9 裁切後下載，解碼為 1200×675。透明區域轉 JPG 時為不透明白底，轉 WebP 時保留透明。加入第二張圖後可產生 ZIP。 |
| Expand | 800×600 透明圖擴展為 800×800，置中時上方新增 100 px，下載解碼為 800×800，左上角保持透明。 |
| Compress | 含 JPG、PNG、WebP、同名 PNG 和損壞檔案的批次可取得四個有效結果及一筆失敗。ZIP 可產生。 |
| Favicon | 下載的 PNG 可解碼為 32×32。ICO 檔頭為單尺寸 ICO，標示 32×32。 |
| 重新整理 | 四頁重新載入後皆清除前一次載入的圖片與結果。 |

## 待驗證

- Safari WebDriver 要求在 Safari 設定開啟「允許遠端自動化」。本機未找到 Firefox。Chrome 窄視窗測試不能覆蓋實體手機的觸控、剪貼簿與下載操作。
- 依規格第 10 節補測鍵盤和觸控拖曳、真實剪貼簿、含 EXIF 方向的照片、長批次取消與記憶體、固定像素裁切、畫布太小的混合批次，以及 ICO 在瀏覽器分頁的實際顯示。壓縮的 TinyPNG 對照與預設參數定案仍屬 Phase 0 待驗證。
- Vite 建置有一則非阻擋性警告。壓縮驗證頁的 libimagequant WASM 包裝模組超過 500 kB。

## 靜態部署

建置會在 `dist/` 產生首頁和四個工具的 `index.html`。把整個 `dist/` 發佈至靜態站點的網域根目錄，伺服器須支援目錄索引。工具路徑可直接開啟或重新整理。部分主機會自動在目錄路徑後加上斜線，路由可辨識兩種形式。

如要發佈到網域子目錄，須另驗證 Vite base、導覽網址與路由。這次已在本機驗證靜態輸出，公開部署仍待指定主機與網址。
