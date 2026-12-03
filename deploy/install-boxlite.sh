#!/usr/bin/env bash
set -euo pipefail
dest="$1"
[[ "$(uname -m)" == x86_64 ]] || { echo 'Pinned Primary client requires Linux x86_64' >&2; exit 1; }
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
curl -fsSL --retry 3 --max-time 180 https://github.com/boxlite-ai/boxlite/releases/download/v0.16.1/boxlite-cli-v0.16.1-x86_64-unknown-linux-gnu.tar.gz -o "$scratch/cli.tar.gz"
printf '%s  %s\n' cb0d1bd2df80cff5e15c32ae9b36d965e06c0756b156ca858a72bc25bac8d89c "$scratch/cli.tar.gz" | sha256sum -c -
tar -xzf "$scratch/cli.tar.gz" -C "$scratch"
binary=$(find "$scratch" -type f -name boxlite -print -quit)
test -n "$binary"
mkdir -p "$dest"
install -m 0755 "$binary" "$dest/boxlite"
"$dest/boxlite" --version
