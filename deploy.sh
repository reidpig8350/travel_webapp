#!/usr/bin/env bash

# ==============================================================================
# 🥐 EuroTrip GCP Cloud Run 自動部署腳本 (一鍵 Cloud Build + Cloud Run)
# ==============================================================================

set -euo pipefail

SERVICE_NAME="euro-trip"
REGION="asia-east1" # 預設台灣機房，可改為其他區域如 europe-west1

echo "🔍 檢查 GCP 部署環境..."

# 1. 檢查 gcloud 是否安裝
if ! command -v gcloud &> /dev/null; then
  echo "❌ 找不到 gcloud 指令，請先安裝 Google Cloud SDK。"
  exit 1
fi

# 2. 檢查當前登入身分
CURRENT_ACCOUNT=$(gcloud config get-value account 2>/dev/null || true)
echo "👤 當前 gcloud 帳號: ${CURRENT_ACCOUNT}"

if [[ "$CURRENT_ACCOUNT" == *"gserviceaccount.com"* ]]; then
  echo "⚠️ 警告：當前帳號為服務帳戶 (${CURRENT_ACCOUNT})，可能缺乏啟用 API 及發布 Cloud Run 的權限。"
  echo "👉 請先在終端機執行: gcloud auth login 以個人 Google 帳號登入，再重新執行本腳本。"
  echo ""
  read -p "是否仍要嘗試繼續？(y/N): " -r CONFIRM
  if [[ ! "$CONFIRM" =~ ^[Yy]$ ]]; then
    exit 1
  fi
fi

# 3. 檢查 GCP Project ID
PROJECT_ID=$(gcloud config get-value project 2>/dev/null || true)
if [ -z "$PROJECT_ID" ]; then
  echo "❌ 尚未設定 GCP Project ID，請先執行: gcloud config set project <YOUR_PROJECT_ID>"
  exit 1
fi
echo "📦 GCP 專案: ${PROJECT_ID}"
echo "🌍 部署區域: ${REGION}"

# 4. 啟用必要 GCP APIs
echo "🔌 檢查並啟用必要的 GCP APIs (Cloud Run, Cloud Build, Artifact Registry)..."
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com --project="${PROJECT_ID}"

# 5. 解析環境變數並生成安全 YAML 配置（避免逗號與特殊符號解析錯誤）
if [ ! -f ".env.local" ]; then
  echo "❌ 找不到 .env.local 檔案，請參考 .env.example 建立並填寫設定。"
  exit 1
fi

echo "⚙️ 讀取 .env.local 與憑證配置，建立 Cloud Run 環境變數檔..."
ENV_YAML_FILE=".env.cloudrun.yaml"

node -e "
const fs = require('fs');
const envContent = fs.readFileSync('.env.local', 'utf-8');
const env = {};
for (const line of envContent.split('\n')) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) continue;
  const eq = trimmed.indexOf('=');
  if (eq === -1) continue;
  const key = trimmed.slice(0, eq).trim();
  let val = trimmed.slice(eq + 1).trim();
  if ((val.startsWith('\"') && val.endsWith('\"')) || (val.startsWith(\"'\") && val.endsWith(\"'\"))) {
    val = val.slice(1, -1);
  }
  if (key === 'GOOGLE_SERVICE_ACCOUNT_KEY') continue;
  env[key] = val;
}

if (fs.existsSync('oauth_client_secret.json')) {
  try {
    const oauthConf = JSON.parse(fs.readFileSync('oauth_client_secret.json', 'utf-8'));
    if (oauthConf.web) {
      if (!env.GOOGLE_CLIENT_ID && oauthConf.web.client_id) env.GOOGLE_CLIENT_ID = oauthConf.web.client_id;
      if (!env.GOOGLE_CLIENT_SECRET && oauthConf.web.client_secret) env.GOOGLE_CLIENT_SECRET = oauthConf.web.client_secret;
    }
  } catch (e) {}
}

env.NODE_ENV = 'production';
env.GCP_PROJECT_ID = env.GCP_PROJECT_ID || '$PROJECT_ID';

let yaml = '';
let publicEnv = '';
for (const [k, v] of Object.entries(env)) {
  yaml += \`\${k}: \${JSON.stringify(String(v))}\n\`;
  if (k.startsWith('NEXT_PUBLIC_')) {
    publicEnv += \`\${k}=\${JSON.stringify(String(v))}\n\`;
  }
}
fs.writeFileSync('${ENV_YAML_FILE}', yaml);
fs.writeFileSync('.env.production', publicEnv);
"

# 確保退出時可保留或清理暫存檔（此檔符合 .env* 已被 .gitignore 忽略）
echo "✅ 環境變數檔與前端建置變數檔 (.env.production) 已安全生成。"

# 6. 第一次部署或更新部署
echo "🛠️ 正在使用 Cloud Build 雲端打包 Dockerfile 並部署至 Cloud Run..."

gcloud run deploy "$SERVICE_NAME" \
  --source . \
  --platform managed \
  --region "$REGION" \
  --project "$PROJECT_ID" \
  --allow-unauthenticated \
  --port 8080 \
  --memory 512Mi \
  --cpu 1 \
  --min-instances 0 \
  --max-instances 2 \
  --env-vars-file "$ENV_YAML_FILE"

# 7. 取得服務網址並更新 OAuth 回呼網址環境變數
SERVICE_URL=$(gcloud run services describe "$SERVICE_NAME" --platform managed --region "$REGION" --project "$PROJECT_ID" --format 'value(status.url)')

echo "🌐 服務網址已取得: ${SERVICE_URL}"
echo "🔄 更新 OAuth Redirect URIs 環境變數..."

gcloud run services update "$SERVICE_NAME" \
  --platform managed \
  --region "$REGION" \
  --project "$PROJECT_ID" \
  --update-env-vars "GOOGLE_OAUTH_REDIRECT_URI=${SERVICE_URL}/api/auth/callback/google,GOOGLE_SHEETS_REDIRECT_URI=${SERVICE_URL}/api/auth/google-sheets/callback" \
  --quiet

echo ""
echo "=============================================================================="
echo "🎉 部署成功！"
echo "🌐 你的 Cloud Run 應用程式網址: ${SERVICE_URL}"
echo "=============================================================================="
echo ""
echo "⚠️ 最後重要步驟：請將以下兩個 Callback 網址加入 Google Cloud Console OAuth 憑證："
echo "   1. 前往 Google Cloud Console -> APIs & Services -> Credentials"
echo "   2. 點擊你的 OAuth 2.0 Client ID"
echo "   3. 在「已授權的重新導向 URI (Authorized redirect URIs)」中新增："
echo "      👉 ${SERVICE_URL}/api/auth/callback/google"
echo "      👉 ${SERVICE_URL}/api/auth/google-sheets/callback"
echo "   4. 點擊儲存即可！"
echo "=============================================================================="
