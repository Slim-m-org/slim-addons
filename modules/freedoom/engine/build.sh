#!/usr/bin/env bash
# Rebuilds the engine to wasm in a pinned emscripten image (needs docker) and copies the results to web/vendor.
# The page build never runs this: it embeds the committed wasm, so `node web/build/build.mjs` needs no docker.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
image="emscripten/emsdk@sha256:90b757eb11fa9a0e3ce4d2d9f76d932a56018e4accc37b5a28b2783751e60eb7"
out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
name="freedoom-engine-build-$$"
docker run --rm --name "$name" -u "$(id -u):$(id -g)" -e HOME=/tmp -e EM_CACHE=/tmp/emcache -e EMCC_CORES=4 --memory 4g --cpus 4 \
  -v "$here:/engine:ro" -v "$out:/out" "$image" bash /engine/build-in-container.sh
mkdir -p "$here/../web/vendor"
cp "$out/doom.js" "$out/doom.wasm" "$here/../web/vendor/"
ls -l "$here/../web/vendor"
