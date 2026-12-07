import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encodeCommand, decodeReply } from "../core/engine-wire";
import { WasmEngine } from "../core/wasm-engine";
const bytes = readFileSync(new URL("../engine/runtime.wasm", import.meta.url));
test("binary commands preserve values, omit undefined fields and keep prototype keys inert", () => {
  const value = {
    text: "Étoile 🌟",
    number: 1 / 3,
    negativeZero: -0,
    boolean: true,
    array: [null, false, "x"],
    nested: { zero: 0 },
    skip: undefined,
  };
  assert.deepEqual(decodeReply(encodeCommand(value)), {
    text: value.text,
    number: value.number,
    negativeZero: -0,
    boolean: true,
    array: value.array,
    nested: value.nested,
  });
  const dangerous = JSON.parse(
    '{"__proto__":{"polluted":true},"constructor":"field"}',
  );
  const result = decodeReply(encodeCommand(dangerous));
  assert.deepEqual(result, dangerous);
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.equal(({} as any).polluted, undefined);
  assert.deepEqual(decodeReply(encodeCommand([NaN, Infinity, undefined])), [
    null,
    null,
    null,
  ]);
  assert.throws(() => encodeCommand("x".repeat(65536)), /too long/);
  let deep: unknown = null;
  for (let i = 0; i < 34; i++) deep = [deep];
  assert.throws(() => encodeCommand(deep), /nested/);
});
test("malformed binary commands are rejected by WASM without poisoning the next call", async () => {
  const instance = (
    await WebAssembly.instantiate(bytes, {
      m: { e: Math.exp, l: Math.log, r: (n: number) => Number(n.toFixed(8)) },
    })
  ).instance;
  const w = instance.exports as unknown as {
    memory: WebAssembly.Memory;
    a: (n: number) => number;
    f: (p: number, n: number) => void;
    b: (p: number, n: number) => number;
    z: () => number;
  };
  const valid = encodeCommand({ op: "stats" });
  const malformed = [
    new Uint8Array(),
    Uint8Array.of(255),
    Uint8Array.of(4, 2, 0, 65),
    Uint8Array.of(4, 1, 0, 255),
    Uint8Array.of(6, 1, 0, 0, 0),
    Uint8Array.of(5, 255, 255),
    Uint8Array.of(9, 0, 0),
    Uint8Array.from([...valid, 0]),
  ];
  for (const command of malformed) {
    assert.throws(() => decodeReply(command));
    const p = w.a(command.length);
    try {
      new Uint8Array(w.memory.buffer, p, command.length).set(command);
      const out = w.b(p, command.length);
      const reply = decodeReply(new Uint8Array(w.memory.buffer, out, w.z()));
      assert.equal(typeof reply.error, "string");
    } finally {
      w.f(p, command.length);
    }
  }
  assert.equal(new WasmEngine(instance).sessions, 0);
});
test("binary command boundary preserves scores and structural metadata", async () => {
  const engine = await WasmEngine.load(bytes),
    search = engine.create({
      moodMix: { calm: 0.8, playful: 0.4 },
      seed: "123456789012345678901234567890",
    });
  try {
    const shape = search.shapes();
    assert.ok(shape.tokens.length > 0 && shape.shapes.length > 0);
    assert.ok(
      shape.tokens.every(
        (t) => Number.isFinite(t.weight) && typeof t.text === "string",
      ),
    );
    assert.equal(search.judge("fuck")?.score, -Infinity);
    assert.throws(
      () => engine.call({ op: "next", id: search.id, count: 257 }),
      /1–256/,
    );
    assert.throws(() => engine.call({ op: "unknown" }), /released/);
  } finally {
    search.dispose();
  }
  assert.equal(engine.sessions, 0);
});
