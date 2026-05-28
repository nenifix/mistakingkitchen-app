#!/bin/bash
# install.sh — mistakingkitchen-app installer
set -euo pipefail

APP_NAME="mistakingkitchen-app"
GITHUB_URL="https://github.com/nenifix/mistakingkitchen-app"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_NAME="mkk-site"

echo "=== ${APP_NAME} installer ==="
echo ""

# --- Check dependencies ---
echo "[1/5] Checking dependencies..."

if ! command -v node &>/dev/null; then
    echo "ERROR: Node.js is not installed. Please install Node.js >= 18 first."
    echo "  https://nodejs.org/"
    exit 1
fi

NODE_MAJOR=$(node -e "process.stdout.write(String(process.versions.node.split('.')[0]))" 2>/dev/null || echo "0")
if [ "$NODE_MAJOR" -lt 18 ]; then
    echo "ERROR: Node.js $(node --version) is too old. Need >= 18."
    exit 1
fi
echo "  Node.js $(node --version) OK"

if ! command -v git &>/dev/null; then
    echo "ERROR: git is not installed."
    exit 1
fi
echo "  $(git --version) OK"

# --- Clone or update ---
echo ""
echo "[2/5] Fetching source..."
cd "$SCRIPT_DIR"

if [ -d ".git" ]; then
    echo "  Existing repo found, pulling latest..."
    git pull origin main 2>/dev/null || git pull origin master 2>/dev/null || echo "  (pull skipped)"
else
    echo "  Cloning from GitHub..."
    git clone "$GITHUB_URL" "$SCRIPT_DIR"
fi

# --- Install dependencies ---
echo ""
echo "[3/5] Installing npm dependencies..."
npm install --production

# --- .env setup ---
echo ""
echo "[4/5] Checking .env..."
if [ ! -f ".env" ] && [ -f ".env.example" ]; then
    cp .env.example .env
    echo "  Created .env from .env.example — edit it with your settings."
elif [ ! -f ".env" ]; then
    echo "  No .env.example found — skipping .env creation."
else
    echo "  .env already exists — skipping."
fi

# --- bin/ launcher ---
echo ""
echo "[5/5] Setting up bin/ launcher..."
mkdir -p bin
if [ ! -f "bin/${BIN_NAME}" ]; then
    cat > "bin/${BIN_NAME}" << 'LAUNCHER'
#!/usr/bin/env bash
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$SCRIPT_DIR"
if [ -f ".env" ]; then
  while IFS='=' read -r key value; do
    [[ "$key" =~ ^#.*$ ]] && continue
    [[ -z "$key" ]] && continue
    export "$key=$value"
  done < .env
fi
exec node server.js "$@"
LAUNCHER
fi
chmod +x "bin/${BIN_NAME}"

# --- Done ---
echo ""
echo "=== ${APP_NAME} installed successfully ==="
echo ""
echo "Run: ./bin/${BIN_NAME}"
echo "Or:  npm start"
echo ""
echo "Developed by nenifix.com"
