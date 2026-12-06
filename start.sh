#!/usr/bin/env bash
# Build the static game into PROJECT_DIR/dist and serve it in the foreground.
set -euo pipefail

PROJECT_DIR="${PROJECT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)}"
cd "$PROJECT_DIR"

PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
BUILD_DIR="$PROJECT_DIR/dist"
DEPLOYMENT_OUTPUT="$OPENCODE_WEB_DIR/deployment-output.json"

run() {
  printf '\n[start] %s\n' "$*"
  /usr/bin/time -p "$@"
}

run mkdir -p "$OPENCODE_WEB_DIR"

if [[ -f package.json ]]; then
  # This project is intentionally dependency-free. If it ever gains a package
  # manifest, install first and build before the static copy below.
  if [[ -f package-lock.json ]]; then
    run npm ci --no-audit --no-fund
  else
    run npm install --no-audit --no-fund
  fi
  if node -e 'const p=require("./package.json");process.exit(p.scripts&&p.scripts.build?0:1)'; then
    run npm run build
  fi
else
  printf '[start] No package.json; static build only.\n'
fi

# Keep the deployment output inside the project and never serve source directly.
run rm -rf "$BUILD_DIR"
run mkdir -p "$BUILD_DIR"
run cp index.html styles.css favicon.svg "$BUILD_DIR"/
run cp -R src "$BUILD_DIR"/src
run test -f "$BUILD_DIR/index.html"

run node -e '
const fs = require("fs");
const [project, directory, output] = process.argv.slice(1);
fs.writeFileSync(output, JSON.stringify({ project, directory }) + "\n");
' "$PROJECT_DIR" "$BUILD_DIR" "$DEPLOYMENT_OUTPUT"
run test -s "$DEPLOYMENT_OUTPUT"

printf '[start] Deployment output: %s\n' "$DEPLOYMENT_OUTPUT"
printf '[start] Serving %s on 0.0.0.0:%s\n' "$BUILD_DIR" "$PORT"
run python3 -u -m http.server "$PORT" --bind 0.0.0.0 --directory "$BUILD_DIR"
