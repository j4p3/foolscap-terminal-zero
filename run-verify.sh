#!/usr/bin/env bash
set -euo pipefail
DESKTOP_DIR="/home/jp/.hermes/hermes-agent/apps/desktop"
SPEC_LINK="$DESKTOP_DIR/e2e/_foolscap-verify.spec.ts"
trap 'rm -f "$SPEC_LINK"' EXIT
cp /home/jp/lib/foolscap-terminal-zero/verify.spec.ts "$SPEC_LINK"
cd "$DESKTOP_DIR"
NODE_PATH="$DESKTOP_DIR/node_modules" ./node_modules/.bin/playwright test _foolscap-verify.spec.ts --reporter=list
