#!/bin/sh
# Fetch only the compatible, pinned IC3O runtime and its licensing material.
set -eu
revision=8e8d35c76ff1a6a32dff3fcb28d409ffa45b88e0
repo=https://github.com/Affect-Dynamics/ic3o-developer-preview.git
dest=${1:?Usage: sh deploy/install-runtime.sh /absolute/new-directory}
case "$dest" in /*) ;; *) echo 'Use an absolute destination' >&2; exit 1;; esac
if [ -e "$dest" ]; then
  echo 'Runtime destination already exists; refusing to overwrite' >&2; exit 1
fi
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT HUP INT TERM
git -C "$scratch" init -q
git -C "$scratch" fetch -q --depth=1 "$repo" "$revision"
test "$(git -C "$scratch" rev-parse FETCH_HEAD)" = "$revision"
git -C "$scratch" archive --format=tar -o "$scratch/runtime.tar" FETCH_HEAD runtime.mjs modes.mjs registry mode LICENSE NOTICE AUTHORS.md
mkdir -p "$dest"
tar -xf "$scratch/runtime.tar" -C "$dest"
printf '%s\n' "$revision" > "$dest/REVISION"
printf 'Installed IC3O %s\n' "$revision"
