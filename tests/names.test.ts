import { test } from "node:test";
import assert from "node:assert/strict";
import { nameFrom } from "../web/src/name-row";

test("Names normalize consistently across generated and reference names", () => {
  assert.deepEqual(nameFrom("Goftoo"), nameFrom("goftoo"));
  assert.deepEqual(nameFrom(" Goftoo "), {
    name: "Goftoo",
    domain: "goftoo.com",
  });
  assert.equal(nameFrom("Studio-42").domain, "studio-42.com");
});
test("References never silently become a different .com address", () => {
  for (const name of [
    "Open AI",
    "figma.com",
    "café",
    "ßound",
    "ıdea",
    "-alpha",
    "alpha-",
    "a".repeat(64),
    "<img src=x>",
  ]) {
    const item = nameFrom(name);
    assert.equal(item.domain, undefined);
  }
  assert.throws(() => nameFrom(""));
  assert.throws(() => nameFrom("a\nb"));
});
