# 放山豬入山放養計畫｜2026→2027 跨年營會離線 PWA 部署包

## 檔案清單
- `index.html`：100% 零外連單檔偽 App（含內嵌圖片與純內嵌 CSS）
- `manifest.json`：手機「加入主畫面」App 圖示與全螢幕設定
- `sw.js`：Service Worker 離線快取（首次開啟即預存，進山零訊號也能開）
- `icon-192.png` / `icon-512.png`：手機桌面山豬 App 圖示
- `.nojekyll`：避免 GitHub Pages 額外編譯

## 快速上線（擇一即可）
1. **GitHub Pages**：建立新 Repo，將本資料夾內全部檔案上傳到 `main` 分支，到 `Settings → Pages` 選 `Deploy from a branch (main / root)`，約 1 分鐘即取得公開網址。
2. **Cloudflare Pages**：登入後選 `Workers & Pages → Create → Pages → Upload assets`，直接拖曳整個資料夾即秒上線。

## 更新內容時的小提醒
之後修改 `index.html` 文案或資料後，記得把 `sw.js` 第一行的 `CACHE_NAME` 改成 `v2`、`v3`，大家的手機就會自動拉取最新版！
