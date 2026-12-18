#!/usr/bin/env bash
# Builds dist/claim-check-<version>.zip, the same file for Chrome Web Store, Edge Add-ons and Firefox AMO.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./manifest.json').version")
rm -rf dist && mkdir -p dist/extension
cp -R manifest.json icons src vendor dist/extension/
(cd dist/extension && zip -qr "../claim-check-${VERSION}.zip" .)
echo "Built dist/claim-check-${VERSION}.zip and dist/extension/ (load unpacked from here)"
