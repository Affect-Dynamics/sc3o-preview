#!/usr/bin/env bash
# Launch a new trusted preview using the already authenticated CLI; --public enables operator login.
set -euo pipefail
name=${1:-sc3o-preview}
mode=${2:---private}
password_source=${SC3O_BOOTSTRAP_PASSWORD_FILE:-}
password_mode=generated
if [[ -n "$password_source" ]]; then
  [[ "$mode" == --public && -f "$password_source" ]] || { echo "Bootstrap password file requires --public" >&2; exit 1; }
  [[ $(cat "$password_source") =~ ^[a-f0-9]{64}$ ]] || { echo "Bootstrap password must be 64 lowercase hex characters" >&2; exit 1; }
  password_mode=provided
fi
[[ "$mode" == --private || "$mode" == --public || "$mode" == --demo ]] || { echo 'Usage: bash deploy/boxlite.sh NAME [--private|--public|--demo]' >&2; exit 1; }
[[ "$name" =~ ^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$ ]] || { echo 'Invalid box name' >&2; exit 1; }
command -v boxlite >/dev/null || { echo 'Install/authenticate the BoxLite CLI first' >&2; exit 1; }
command -v node >/dev/null || { echo 'Install Node.js on the launcher host first' >&2; exit 1; }
command -v timeout >/dev/null || { echo 'Install coreutils (timeout) first' >&2; exit 1; }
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
export SC3O_REVISION="$1" IC3O_ROOT="$base/ic3o" SC3O_DATA="$base/workspace" SC3O_PORT=8788 SC3O_BIND=127.0.0.1 SC3O_REQUIRE_RUNTIME=1 SC3O_LIVE_ENABLED=0
npm test
if [[ "$2" != --demo ]]; then
  bash deploy/install-boxlite.sh "$base/bin"
  export SC3O_BOXLITE_BIN="$base/bin/boxlite"
fi
if [[ "$2" == --public || "$2" == --demo ]]; then
  export SC3O_BIND=0.0.0.0 SC3O_PRIVATE_DEPLOY=1 SC3O_PUBLIC_MODE=1
  export SC3O_PUBLIC_ORIGIN_FILE="$base/public-origin" SC3O_OPERATOR_PASSWORD_FILE="$base/operator-password"
  if [[ "$2" == --demo ]]; then export SC3O_DEMO_MODE=1; else
  if [[ "$3" == provided ]]; then
    for ((i=0;i<120;i++)); do [[ -s /home/node/sc3o-operator-bootstrap ]] && break; sleep 1; done
    [[ -s /home/node/sc3o-operator-bootstrap ]]
    install -m 0600 /home/node/sc3o-operator-bootstrap "$SC3O_OPERATOR_PASSWORD_FILE"
    rm -f /home/node/sc3o-operator-bootstrap
  elif [[ ! -f "$SC3O_OPERATOR_PASSWORD_FILE" ]]; then
    node -e "process.stdout.write(require(\"node:crypto\").randomBytes(32).toString(\"hex\"))" > "$SC3O_OPERATOR_PASSWORD_FILE"
  fi
  chmod 600 "$SC3O_OPERATOR_PASSWORD_FILE"
  fi
fi
exec node server.mjs
' _ "$revision" "$mode" "$password_mode"
# From here onward the newly provisioned box belongs to this invocation.
cleanup(){ status=$?; if ((status!=0)); then
  echo "Deployment failed; withdrawing this box's endpoint and stopping it." >&2
  if [[ "$mode" != --private ]]; then
    timeout 20 boxlite network tunnel "$name" 8788 --revoke >/dev/null 2>&1 || true
    timeout 20 boxlite network inbound "$name" disabled >/dev/null 2>&1 || true
  fi
  timeout 30 boxlite stop "$name" >/dev/null 2>&1 || true
fi; }
trap cleanup EXIT
if [[ "$password_mode" == provided ]]; then
  copied=0
  for ((i=0;i<15;i++)); do
    if timeout 15 boxlite cp "$password_source" "$name:/home/node/sc3o-operator-bootstrap" >/dev/null 2>&1; then copied=1; break; fi
    sleep 2
  done
  [[ "$copied" == 1 ]] || { echo "Could not install operator credential" >&2; exit 1; }
fi
echo 'Waiting for runtime and startup tests...'
ready=0
for ((i=0;i<60;i++)); do
  if timeout 10 boxlite exec "$name" -- node -e "fetch('http://127.0.0.1:8788/healthz',{signal:AbortSignal.timeout(3000)}).then(async r=>{const j=await r.json();if(!r.ok||!j.runtime)process.exitCode=1}).catch(()=>{process.exitCode=1})" >/dev/null 2>&1; then ready=1; break; fi
  sleep 3
done
[[ "$ready" == 1 ]] || { echo "Guest never became healthy: $name" >&2; exit 1; }
if [[ "$mode" == --private ]]; then
  echo "Private box ready. Access with: boxlite network tunnel $name 8788 --private --listen 127.0.0.1:8788"
  exit 0
fi
echo 'Enabling inbound network and publishing HTTPS port 8788...'
timeout 30 boxlite network inbound "$name" enabled
tunnel=$(timeout 30 boxlite network tunnel "$name" 8788)
# Accept exactly one bare HTTPS origin from the CLI's output. Reject tokens, paths and ambiguous output.
url=$(printf '%s\n' "$tunnel" | node -e '
let s="";process.stdin.on("data",c=>s+=c);process.stdin.on("end",()=>{
 const urls=[...new Set((s.match(/https:\/\/[^\s"<>]+/g)||[]).map(v=>v.replace(/[),.;]+$/,"")))];
 if(urls.length!==1)throw Error("Expected one HTTPS tunnel URL");
 const u=new URL(urls[0]);if(u.username||u.password||u.pathname!=="/"||u.search||u.hash)throw Error("Expected a bare HTTPS origin");
 console.log(u.origin);
});')
timeout 30 boxlite exec "$name" -- bash -c 'umask 077; printf "%s\n" "$1" > /home/node/sc3o-deployment/public-origin' _ "$url"
# Check the actual public route; never report success for a failed proxy or login bypass.
echo 'Checking the public HTTPS endpoint...'
ok=0
for ((i=0;i<15;i++)); do
  if node -e '
const [url,mode]=process.argv.slice(1);
(async()=>{const r=await fetch(url+"/api/workspace",{redirect:"error",signal:AbortSignal.timeout(5000)});
if(mode==="--demo"){if(!r.ok||!(await r.json()).demo)throw Error("Demo not ready");}
else if(r.status!==401||!r.headers.get("www-authenticate")?.startsWith("Basic "))throw Error("Operator protection not verified");
})().catch(()=>{process.exitCode=1})' "$url" "$mode"; then ok=1; break; fi
  sleep 2
done
[[ "$ok" == 1 ]] || { echo "HTTPS route did not pass verification" >&2; exit 1; }
printf '\nREADY: %s\n' "$url"
if [[ "$mode" == --public ]]; then
  echo 'Username: operator'
  if [[ "$password_mode" == generated ]]; then
    printf 'Password: '
    timeout 15 boxlite exec "$name" -- cat /home/node/sc3o-deployment/operator-password
    printf '\n'
  else
    echo 'Password: your configured SC3O_OPERATOR_PASSWORD secret (not printed)'
  fi
else
  echo 'No login. Browser-local edits, fixed order native execution, recorded simulated transfer.'
fi
printf 'Close when finished: boxlite network tunnel %s 8788 --revoke && boxlite stop %s\n' "$name" "$name"
