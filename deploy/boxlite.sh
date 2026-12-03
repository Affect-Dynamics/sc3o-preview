#!/usr/bin/env bash
# Launch a new trusted preview using the already authenticated CLI; --public enables operator login.
set -euo pipefail
name=${1:-sc3o-preview}
mode=${2:---private}
[[ "$mode" == --private || "$mode" == --public ]] || { echo 'Usage: bash deploy/boxlite.sh NAME [--private|--public]' >&2; exit 1; }
[[ "$name" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$ ]] || { echo 'Invalid box name' >&2; exit 1; }
command -v boxlite >/dev/null || { echo 'Install/authenticate the BoxLite CLI first' >&2; exit 1; }
cd "$(dirname "$0")/.."
revision=$(git rev-parse HEAD)
[[ "$revision" =~ ^[a-f0-9]{40}$ ]] || exit 1
# Verify this is a published revision; never transfer the local .env or uncommitted files.
git fetch -q origin main
git merge-base --is-ancestor "$revision" FETCH_HEAD || { echo 'Use a checkout of origin/main' >&2; exit 1; }
if [[ -n $(git status --porcelain --untracked-files=no) ]]; then echo 'Commit or discard tracked changes before deployment' >&2; exit 1; fi
printf 'Launching %s at %s (0.5 CPU, 512 MiB). Cloud usage may be billed.\n' "$name" "$revision"
# Public mode requires an operator password and exact HTTPS origin before serving workspace requests.
# The box command stays alive as the service; restarting retains data if the provider retains its disk.
boxlite run -d --name "$name" --cpus 0.5 --memory 512 --user node --workdir /home/node node:22-bookworm bash -c '
set -euo pipefail
umask 077
export HOME=/home/node
base=/home/node/sc3o-deployment
mkdir -p "$base"
app="$base/app-$1"
if [[ ! -d "$app" ]]; then
  git init -q "$app"
  git -C "$app" fetch -q --depth=1 https://github.com/Affect-Dynamics/sc3o-preview.git "$1"
  git -C "$app" checkout -q --detach FETCH_HEAD
fi
test "$(git -C "$app" rev-parse HEAD)" = "$1"
cd "$app"
if [[ ! -f "$base/ic3o/REVISION" ]]; then sh deploy/install-runtime.sh "$base/ic3o"; fi
test "$(cat "$base/ic3o/REVISION")" = 8e8d35c76ff1a6a32dff3fcb28d409ffa45b88e0
export IC3O_ROOT="$base/ic3o" SC3O_DATA="$base/workspace" SC3O_PORT=8788 SC3O_BIND=127.0.0.1 SC3O_REQUIRE_RUNTIME=1 SC3O_LIVE_ENABLED=0
npm test
if [[ "$2" == --public ]]; then
  export SC3O_BIND=0.0.0.0 SC3O_PRIVATE_DEPLOY=1 SC3O_PUBLIC_MODE=1
  export SC3O_PUBLIC_ORIGIN_FILE="$base/public-origin" SC3O_OPERATOR_PASSWORD_FILE="$base/operator-password"
  if [[ ! -f "$SC3O_OPERATOR_PASSWORD_FILE" ]]; then
    node -e "process.stdout.write(require(\"node:crypto\").randomBytes(32).toString(\"hex\"))" > "$SC3O_OPERATOR_PASSWORD_FILE"
  fi
  chmod 600 "$SC3O_OPERATOR_PASSWORD_FILE"
fi
exec node server.mjs
' _ "$revision" "$mode"
printf '\nBox requested. Check readiness with:\n  boxlite exec %s -- node -e "fetch(\x27http://127.0.0.1:8788/healthz\x27).then(r=>r.text()).then(console.log)"\n' "$name"
if [[ "$mode" == --public ]]; then
  printf 'After health is ready, run: boxlite network tunnel %s 8788\n' "$name"
  printf 'Set the returned HTTPS origin and retrieve the operator password as described in deploy/README.md.\n'
else
  printf 'Private access: boxlite network tunnel %s 8788 --private --listen 127.0.0.1:8788\n' "$name"
fi
