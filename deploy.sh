#!/bin/bash
# ============================================
# Mista King Kitchen — Hostinger Deploy Script
# ============================================
#
# Run this script to deploy the Node.js app to Hostinger.
# It pushes to Hostinger's Git remote which auto-deploys.
#
# Prerequisites:
# 1. Git enabled in Hostinger hPanel → Advanced → Git
# 2. Repository URL copied from hPanel
# 3. hPanel username and SSH key configured
#
# Usage:
#   bash deploy.sh
# ============================================

set -e

APP_DIR="$(cd "$(dirname "$0")" && pwd)"
DEPLOY_BRANCH="main"

echo "============================================"
echo "  MISTA KING KITCHEN — Deploy to Hostinger"
echo "============================================"
echo ""

# Check if hostinger remote exists
if ! git remote | grep -q "hostinger"; then
    echo "[SETUP] Hostinger remote not found."
    echo ""
    echo "To set up, paste your Hostinger Git repository URL from hPanel."
    echo "It looks like: ssh://username@domain.com:port/~/git/repo.git"
    echo ""
    read -p "Enter Hostinger Git URL: " HOSTINGER_GIT_URL

    git remote add hostinger "$HOSTINGER_GIT_URL"
    echo "[OK] Remote 'hostinger' added: $HOSTINGER_GIT_URL"
    echo ""
fi

# Show current status
echo "[INFO] Building for deployment..."
cd "$APP_DIR"

# Ensure package.json and server.js are up to date
if [ ! -f "server.js" ]; then
    echo "[ERROR] server.js not found in $APP_DIR"
    exit 1
fi

if [ ! -f "package.json" ]; then
    echo "[ERROR] package.json not found in $APP_DIR"
    exit 1
fi

# Copy latest HTML from root if newer
ROOT_HTML="$(dirname "$APP_DIR")/public/index.html"
if [ -f "$ROOT_HTML" ]; then
    cp "$ROOT_HTML" "$APP_DIR/public/index.html"
    echo "[OK] Updated public/index.html"
fi

# Commit any changes
cd "$(dirname "$APP_DIR")"
git add hostinger/
git diff --cached --quiet || git commit -m "Deploy MKK app to Hostinger — $(date '+%Y-%m-%d %H:%M')"

echo ""
echo "[DEPLOY] Pushing to Hostinger..."
echo ""

# Push to Hostinger
git push hostinger HEAD:main --force

echo ""
echo "============================================"
echo "  DEPLOYED SUCCESSFULLY!"
echo "============================================"
echo ""
echo "Next steps on Hostinger:"
echo "  1. hPanel → Node.js → make sure it's enabled"
echo "  2. Set startup file: hostinger/server.js"
echo "  3. Run 'npm install' in the terminal"
echo "  4. Create .env with SMTP credentials"
echo "  5. Restart the app"
echo ""
echo "Your site should be live at your domain."
echo ""
