#!/usr/bin/env bash
# Builds the web app and deploys it to Fly.io as a static site (deploy/fly.toml).
#
#   npm run deploy:web                 # build and deploy
#   npm run deploy:web -- --stage DIR  # build and write the Docker context to DIR, no deploy
#
# Needs flyctl, signed in with `fly auth login` or with FLY_API_TOKEN set, which is how
# .github/workflows/web-release.yml runs it. The app must exist once:
#   fly apps create react-native-chess-web
set -euo pipefail

app="$(cd "$(dirname "$0")/.." && pwd)"
cd "$app"

if [[ "${1:-}" == "--stage" ]]; then
  stage="${2:?--stage needs a directory}"
  mkdir -p "$stage"
else
  stage="$(mktemp -d)"
  trap 'rm -rf "$stage"' EXIT
fi

npm run build:web
cp deploy/Dockerfile deploy/Caddyfile "$stage/"
rsync -a --delete --exclude '*.map' dist-web/ "$stage/site/"
# Works on the staged copy, so dist-web/ stays as exported for Electron.
node scripts/optimize-web-export.js "$stage/site"

if [[ "${1:-}" == "--stage" ]]; then
  echo "Staged in $stage"
  exit 0
fi

flyctl deploy "$stage" --config "$app/deploy/fly.toml" --dockerfile "$stage/Dockerfile" --remote-only --ha=false
