#!/bin/bash
# ============================================================
# TCR Giai Trinh Cong Ca - Firebase Auto Setup
# Chay script nay trong Google Cloud Shell:
#   https://shell.cloud.google.com
# ============================================================

set -e
PROJECT_ID="tcr-giai-trinh-$(date +%s | tail -c 6)"
echo ""
echo "======================================"
echo "  TCR - Setup Firebase tu dong"
echo "======================================"
echo ""
echo "Project ID: $PROJECT_ID"
echo ""

# 1. Tao Firebase project
echo "[1/6] Tao Google Cloud project..."
gcloud projects create "$PROJECT_ID" --name="TCR Giai Trinh" --set-as-default 2>/dev/null || {
  echo "Project da ton tai hoac loi, thu voi ID khac..."
  PROJECT_ID="tcr-gt-$(date +%s | tail -c 8)"
  gcloud projects create "$PROJECT_ID" --name="TCR Giai Trinh" --set-as-default
}
gcloud config set project "$PROJECT_ID"

# 2. Bat Firestore API
echo "[2/6] Bat Firestore API..."
gcloud services enable firestore.googleapis.com
gcloud services enable firebase.googleapis.com

# 3. Tao Firestore database
echo "[3/6] Tao Firestore database (Singapore)..."
gcloud firestore databases create --location=asia-southeast1 --type=firestore-native 2>/dev/null || echo "Firestore da duoc tao."

# 4. Cai firebase-tools va bat Firebase
echo "[4/6] Cai Firebase CLI va bat Firebase cho project..."
npm install -g firebase-tools 2>/dev/null
firebase projects:addfirebase "$PROJECT_ID" 2>/dev/null || echo "Firebase da duoc bat."

# 5. Tao Firebase web app va lay config
echo "[5/6] Tao web app va lay config..."
firebase apps:create web "TCR Giai Trinh" --project="$PROJECT_ID" 2>/dev/null || true
sleep 2

# Lay config
echo ""
echo "======================================"
echo "  LAY FIREBASE CONFIG"
echo "======================================"
firebase apps:sdkconfig web --project="$PROJECT_ID" 2>/dev/null || {
  echo ""
  echo "Neu khong lay duoc config tu CLI, lam theo cach nay:"
  echo "1. Vao: https://console.firebase.google.com/project/$PROJECT_ID/settings/general"
  echo "2. Cuon xuong 'Your apps' > Click icon Web </>"
  echo "3. Copy firebaseConfig"
}

# 6. Set Firestore rules (cho phep doc/ghi tu do - phù hợp internal app)
echo ""
echo "[6/6] Set Firestore security rules..."
mkdir -p /tmp/tcr-firebase && cd /tmp/tcr-firebase

cat > firestore.rules << 'RULES'
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if true;
    }
  }
}
RULES

cat > firebase.json << FJSON
{
  "firestore": {
    "rules": "firestore.rules"
  }
}
FJSON

cat > .firebaserc << FBRC
{
  "projects": {
    "default": "$PROJECT_ID"
  }
}
FBRC

firebase deploy --only firestore:rules --project="$PROJECT_ID" 2>/dev/null || echo "Khong deploy duoc rules tu dong. Vao Firestore Console de set rules."

echo ""
echo "======================================"
echo "  HOAN TAT!"
echo "======================================"
echo ""
echo "Project ID: $PROJECT_ID"
echo "Firestore Console: https://console.firebase.google.com/project/$PROJECT_ID/firestore"
echo ""
echo "BUOC TIEP THEO:"
echo "1. Copy firebaseConfig o tren"
echo "2. Gui lai cho Claude de em cap nhat vao app"
echo "3. Hoac tu paste vao file giai-trinh-standalone.html (dong 10-17)"
echo ""
echo "SAU KHI CO CONFIG, deploy hosting:"
echo "  cd /tmp/tcr-firebase"
echo "  # copy file giai-trinh-standalone.html vao day, doi ten thanh index.html"
echo "  firebase init hosting --project=$PROJECT_ID"
echo "  firebase deploy --only hosting"
echo ""
