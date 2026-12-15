# Finote｜學生記帳

Finote 是一套以學生為主要對象的響應式記帳 Web App。介面採黑白灰視覺，支援電腦與手機。可使用 Google 登入、記錄新台幣收入與支出、為紀錄附上照片憑證、按日/月/年查看總金額，並分開查看支出與收入類別圓餅圖。

## 功能

- Google 登入；使用者資料以 Firebase UID 隔離。
- 收支金額、新增/修改/刪除、日期日曆選擇及必填類別。
- 預設類別：餐飲、交通、學習、娛樂、生活、零用錢、打工、獎學金。可改名稱或新增；預設類別不可刪除。
- 收據照片以瀏覽器縮圖後存入 `users/{uid}/attachments/{transactionId}`；每筆最多一張、Base64 編碼資料最多 700 KiB；不使用 Firebase Storage。
- 日、月、年摘要；支出及收入分類圖各自獨立，點選類別可看該期間合計及紀錄。
- 桌機側欄與手機底部導覽，自適應排版。
- 未設定 Firebase 時可用「體驗示範」在此瀏覽器試用範例資料。示範資料存於瀏覽器，不會同步到 Firebase。

## Firebase 設定與部署

Firebase 專案 `project-2495653742789047028` 已寫入 `.firebaserc`；GitHub Pages 網址為 `https://serein815.github.io/1204/`。前端設定位於 `firebase-config.js`。Firebase Web config 是公開識別設定，不可放入 Admin 私鑰、服務帳戶金鑰或管理權杖。

第一次設定或更換 Firebase 專案時，請確認 Google Authentication、Cloud Firestore 與 GitHub Pages 授權網域已啟用。Firestore Rules 位於 `firestore.rules`，發布程式碼不會自動發布 Rules；在有 Firebase CLI 的開發環境登入專案後，執行 `firebase deploy --only firestore:rules --project project-2495653742789047028`。請使用 Firebase Spark 免費方案，本專案不需要 Cloud Storage。

GitHub Pages 目前由 GitHub repository 的 `main` 根目錄發布，純靜態 HTML/CSS/JavaScript 不需建置步驟。將變更提交至 `main` 後，確認 GitHub Actions 的 Pages deployment 成功，再從公開網址檢查網站。

## 資料與免費額度

使用者資料位於 `users/{uid}` 之下，包含 `categories`、`transactions` 與 `attachments/{transactionId}`。交易的 `attachmentId` 指向附件文件；附件含 `transactionId`、`contentType`、`encoding`、Base64 `data` 與 `compressedSizeBytes`。新照片限制 JPEG/WebP、Base64 資料不超過 700 KiB；前端與 Rules 使用相同限制。舊版交易子集合中的照片會在該交易下次儲存時遷移。Rules 限制登入者只存取自己的資料。Firestore 免費額度有每日讀寫及儲存限制；大量照片會較快用完免費儲存空間。

## 開發

本專案使用原生 HTML、CSS、JavaScript ES modules 與 Firebase Web SDK CDN，不需 npm build。新紀錄在開啟表單時產生穩定 ID，失敗後重試仍使用同一 ID，避免逾時回應造成重複新增。開發時可用任何靜態 HTTP server 提供 `index.html`；Google 登入需使用 Firebase 授權網域。請勿在前端放置 Firebase Admin 私鑰或服務帳戶憑證。
