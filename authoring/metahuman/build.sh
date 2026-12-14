#!/bin/bash
# From repository root, with a local checkout of Epic's MIT OpenRigLogic.
set -eu
ORL=${1:?Pass the path to OpenRigLogic at d3d329bbd6992ac38adc1c1b24203ceb998f75c0}
out=${2:-work/riglogic}
test "$(git -C "$ORL" rev-parse HEAD)" = d3d329bbd6992ac38adc1c1b24203ceb998f75c0
mkdir -p "$out"
base=(-GNinja -S "$ORL" -DRL_BUILD_TESTS=OFF -DRL_BUILD_EXAMPLES=OFF -DRL_BUILD_BENCHMARKS=OFF -DBUILD_SHARED_LIBS=OFF)
cmake "${base[@]}" -B "$out/build" -DCMAKE_BUILD_TYPE=Release
cmake --build "$out/build" -j 5
emcmake cmake "${base[@]}" -B "$out/wasm" -DCMAKE_BUILD_TYPE=MinSizeRel \
 '-DCMAKE_CXX_FLAGS_MINSIZEREL=-Oz -DNDEBUG -flto -fno-exceptions -include type_traits -include cstdint -include algorithm -include limits -include cstddef' \
 -DRL_DISABLE_RUNTIME_FEATURE_DETECTION=ON -DRL_BUILD_WITH_XZY_ROTATION_ORDER=OFF -DRL_BUILD_WITH_YXZ_ROTATION_ORDER=OFF \
 -DRL_BUILD_WITH_YZX_ROTATION_ORDER=OFF -DRL_BUILD_WITH_ZXY_ROTATION_ORDER=OFF -DRL_BUILD_WITH_ZYX_ROTATION_ORDER=OFF
cmake --build "$out/wasm" -j 5
src=authoring/metahuman
"${CXX:-c++}" -std=c++17 -O2 -I"$ORL/include" "$src/author.cpp" "$out/build/libriglogic413_2_9.a" -o "$out/author"
"${CXX:-c++}" -std=c++17 -O2 -I"$ORL/include" "$src/check.cpp" "$src/solve.cpp" "$out/build/libriglogic413_2_9.a" -o "$out/check"
em++ -std=c++17 -Oz -flto -fno-exceptions -I"$ORL/include" "$src/solve.cpp" "$out/wasm/libriglogic413_2_9.a" \
 -sSTANDALONE_WASM -sFILESYSTEM=0 -sMALLOC=emmalloc -sINITIAL_MEMORY=2097152 -sSTACK_SIZE=131072 -sALLOW_MEMORY_GROWTH=0 -sASSERTIONS=0 \
 -sEXPORTED_FUNCTIONS='["_dnaBytes","_controls","_result","_bindFace","_solveFace"]' --no-entry -o src/metahuman/openriglogic.wasm
chmod 644 src/metahuman/openriglogic.wasm
node --input-type=module -e 'import {writeFileSync} from "node:fs";const p=JSON.parse(process.argv[1]);writeFileSync(process.argv[2],Float32Array.from(p.flat()));' "$(cat "$src/pivots.json")" "$out/pivots.bin"
"$out/author" "$out/pivots.bin" src/metahuman/hinako.dna
node tests/v19-riglogic.mjs "$out/check"
