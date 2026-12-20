#!/usr/bin/env bash
# Runs inside the pinned emscripten image: engine sources in /engine, results in /out.
set -euo pipefail
cd /engine
mkdir -p /out
SRC=$(ls src/*.c choc/*.c slim/*.c | grep -v -e '^src/gusconf.c$' | sort)
emcc -O3 -std=gnu99 -w \
  -DFEATURE_SOUND -DDOOMGENERIC_RESX=320 -DDOOMGENERIC_RESY=200 \
  -Isrc -Ichoc \
  -fdebug-prefix-map=/engine=engine -ffile-prefix-map=/engine=engine \
  $SRC \
  -o /out/doom.js \
  -sMODULARIZE=1 -sEXPORT_NAME=createDoom -sENVIRONMENT=web \
  -sALLOW_MEMORY_GROWTH=1 -sINITIAL_MEMORY=33554432 -sSTACK_SIZE=524288 \
  -sFILESYSTEM=1 -sFORCE_FILESYSTEM=1 -sEXIT_RUNTIME=0 -sNO_DYNAMIC_EXECUTION=1 \
  -sMALLOC=emmalloc -sASSERTIONS=0 -sSUPPORT_ERRNO=0 \
  -sEXPORTED_RUNTIME_METHODS=FS,HEAPU8,HEAP16,callMain \
  -sEXPORTED_FUNCTIONS=_main,_malloc,_free \
  -sINVOKE_RUN=0 \
  \
  -lm
