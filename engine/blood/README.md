The analysis worker uses Blood for the dial grid, the nearby-name beam and the final sort keys. If this module fails to load, the original search paths still work. The generator is in Rust.

The checked-in WebAssembly is enough for `npm ci`, `npm test` and `npm run build`. The build checks the source and module hashes and rejects host imports.

To rebuild from the repo root, put Blood 0.0.26 on PATH and point to the clang and wasm-ld from WASI SDK 35.

```sh
(cd engine/blood && blood check && blood test)
BLOOD_CC="$WASI_SDK_PATH/bin/clang" WASM_LD="$WASI_SDK_PATH/bin/wasm-ld" npm run build:blood
npm run test:wasm
```

The native tests use the host C compiler. The release linker reserves a 32 KiB stack. The worker grows memory once and shares scratch space between synchronous calls. Keep the offsets in `web/src/blood-fit.ts` and `web/src/blood-rank.ts` in sync with `main.blood`.
