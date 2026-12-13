# Euro Trip

可為每趟旅行選擇資料來源的 Next.js 旅行 WebApp。支援 App 內建 **Google Cloud Firestore (NoSQL Document Store)** 與使用者自己的 **Google Sheet**；行程與記帳都以固定 UUID 識別。Google Sheet 的資料順序就是 App 的行程順序，手動排序時請選取整列，包含 M 欄 ID。

## 本地啟動

1. 確保 GCP 專案已啟用 **Cloud Firestore (Native 模式)**，並將服務帳戶金鑰放置於專案根目錄 `gcp_service_account_key.json`（或使用 `gcloud auth application-default login`）。
2. 複製 `.env.example` 為 `.env.local` 並設定 `GCP_PROJECT_ID`、`AUTH_SECRET`、`SHEET_TOKEN_ENCRYPTION_KEY`、Google OAuth 憑證與兩個 callback URL。
3. 在 Google Cloud Console 啟用 Google Sheets API，OAuth 同意畫面加入 `https://www.googleapis.com/auth/spreadsheets` scope，並將以下兩個 URL 設為授權重新導向 URI：
   - `http://localhost:3000/api/auth/callback/google`
   - `http://localhost:3000/api/auth/google-sheets/callback`
4. 執行：

```bash
npm ci
npm run dev
```

登入後先建立旅行並選擇 App DB (Firestore) 或自己的 Google Sheet。Google Sheet 模式會先要求使用者授權，接著可建立新試算表或連接現有試算表。連接舊版 `Itinerary`/`Expenses` 分頁時，輸入行程分頁名稱 `Itinerary`；缺少的 M 欄 ID 會在讀取時補上。既有試算表資料可在設定中明確匯入至 Firestore。

## 資料與權限

- 採用階層式文件結構：`users/{googleSub}`、`users/{googleSub}/connections/{connectionId}`、`trips/{tripId}`、`trips/{tripId}/itinerary/{itemId}` 與 `trips/{tripId}/expenses/{expenseId}`。
- 每次讀寫旅行都依登入使用者驗證 owner；Google Sheet OAuth refresh token 以 AES-256-GCM 加密存入 Firestore，金鑰由 `SHEET_TOKEN_ENCRYPTION_KEY` 提供。請將金鑰放在 Secret Manager，並妥善備份。
- Sheet 行程與記帳沿用 A–L 欄；M 欄為固定 ID，記帳 N 欄為照片網址。更新、刪除及拖拉依 ID 重新找列。匯入／匯出是明確的資料複製操作，沒有即時雙向同步。
- 來源切換 API 只接受空旅行，以免無意中隱藏既有資料。已有資料時使用匯入／匯出建立副本。
- `ALLOWED_EMAILS` 可選；設定後僅允許清單內的 Google 帳號登入，不設定時可註冊。
- `GOOGLE_MAPS_API_KEY` 可選；設定後啟用 Google Maps Geocoding API 高精準景點搜尋與反向定位。未設定時，貼上 Google Maps 分享連結仍 100% 正常自動解析，搜尋則自動 fallback 至 OpenStreetMap。

## Cloud Run / Cloud Firestore

Cloud Run 部署無需建立 Cloud SQL，直接透過服務執行身分的 IAM 權限（`Cloud Datastore User`）連線同專案的 Cloud Firestore，完全享有 Firestore 每日免費讀寫額度。

`deploy-cloudrun.sh` 需要先設定 `AUTH_SECRET_SECRET`、`SHEET_TOKEN_ENCRYPTION_KEY_SECRET`、`GOOGLE_CLIENT_ID_SECRET`、`GOOGLE_CLIENT_SECRET_SECRET` 與 `APP_BASE_URL`。其中 `*_SECRET` 是 Secret Manager 的 secret 名稱，`APP_BASE_URL` 是正式 HTTPS 網址；兩個 OAuth callback URL 也須登記在 Google Cloud Console。
