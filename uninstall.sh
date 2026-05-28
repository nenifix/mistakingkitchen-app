#!/bin/bash
# uninstall.sh — mistakingkitchen-app uninstaller
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
echo "=== mistakingkitchen-app uninstaller ==="
echo "Developed by nenifix.com"
echo ""
echo "This will remove mistakingkitchen-app from: $SCRIPT_DIR"
echo ""
read -p "Are you sure? [y/N] " confirm
[[ "$confirm" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 0; }
echo ""
echo "Stop the server first:"
echo "  pkill -f mistakingkitchen"
echo "  pkill -f 'node server.js'"
echo ""
echo "Then delete the app directory:"
echo "  rm -rf \"$SCRIPT_DIR\""
echo ""
echo "mistakingkitchen-app uninstall complete."
