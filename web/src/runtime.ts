import { WasmEngine } from "../../core/wasm-engine";
let instance: WasmEngine | undefined;
let pending: Promise<WasmEngine> | undefined;
export function loadRuntime() {
  return (pending ??= fetch(
    new URL("../../engine/runtime.wasm", import.meta.url),
  )
    .then((response) => {
      if (!response.ok)
        throw Error(
          "The name engine could not load. Reload the app and try again.",
        );
      return WasmEngine.load(response);
    })
    .then((engine) => (instance = engine))
    .catch((error) => {
      pending = undefined;
      throw error;
    }));
}
export function runtime() {
  if (!instance) throw Error("The name engine is not ready.");
  return instance;
}
