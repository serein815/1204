# Finote｜學生記帳

Finote 是一套以學生為主要對象的響應式記帳 Web App。介面採黑白灰視覺，支援電腦與手機。可使用 Google 登入、記錄新台幣收入與支出、為紀錄附上照片憑證、按日/月/年查看總金額，並分開查看支出與收入類別圓餅圖。

## 功能

- Google 登入；使用者資料以 Firebase UID 隔離。
- 收支金額、新增/修改/刪除、日期日曆選擇及必填類別。
- 預設類別：餐飲、交通、學習、娛樂、生活、零用錢、打工、獎學金。可改名稱或新增；預設類別不可刪除。
- 收據照片以瀏覽器縮圖後存入 Firestore，每筆最多一張，目標小於 525 KB；不使用 Firebase Storage。
- 日、月、年摘要；支出及收入分類圖各自獨立，點選類別可看該期間合計及紀錄。
- 桌機側欄與手機底部導覽，自適應排版。
- 未設定 Firebase 時可用「體驗示範」在此瀏覽器試用範例資料。示範資料存於瀏覽器，不會同步到 Firebase。

## Firebase 設定（免費方案）

1. Firebase 專案已指定為 `project-2495653742789047028`（顯示名稱 `1204-1`），並寫入 `.firebaserc`。確認此專案使用 Spark 免費方案；建立 Web App，啟用 Google Authentication，建立 Cloud Firestore Native/Standard 資料庫（建議位置 `asia-east1`）。本專案不需要 Cloud Storage。
2. 把 Web App 的 `apiKey`、`authDomain`、`projectId`、`appId` 填入 `firebase-config.js`。這些是前端設定值，不是服務帳戶私鑰；Firestore 安全性由 `firestore.rules` 負責。
3. 在 Firebase Authentication 的授權網域加入 `localhost` 與 `serein815.github.io`。部署後網址為 `https://serein815.github.io/1204/`。
4. 安裝 Node.js 後，在此目錄執行 `npx -y firebase-tools@latest login`，再執行 `npx -y firebase-tools@latest deploy --only firestore:rules --project <你的Firebase專案ID>`。規則與索引設定已放在 `firebase.json`。
5. 在 GitHub 儲存庫 Settings → Pages，選擇從 `main` 分支的 `/ (root)` 部署。這是純靜態網站，不需建置步驟。

## 資料與免費額度

使用者資料位於 `users/{uid}` 之下，包含 `categories`、`transactions` 和個別交易的 `attachments/receipt`。規則只允許登入者讀寫自己的資料，且驗證欄位、類別、交易金額、圖片大小與時間戳。Firestore 免費額度有每日讀寫/儲存限制；大量照片會較快用完免費儲存空間。照片會先縮小、壓縮，圖片大小上限由前端及規則共同限制。

## 開發

本專案使用原生 HTML、CSS、JavaScript ES modules 與 Firebase Web SDK CDN，不需 npm build。開發時可用任何靜態 HTTP server 提供 `index.html`；Google 登入需使用 Firebase 授權網域。請勿在前端放置 Firebase Admin 私鑰或服務帳戶憑證。
