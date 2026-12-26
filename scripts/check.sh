#!/usr/bin/env bash
# The check of this repo: package the app, then run it with no screen against a stand-in server.
set -euo pipefail
cd "$(dirname "$0")/.."
npm ci --no-fund --no-audit
npm run package
npm test
