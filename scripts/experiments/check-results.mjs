// Replay the release checks using only the recorded numbers, without a browser.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const path =
  process.argv[2] ??
  new URL("../../docs/v2/browser-benchmarks.json", import.meta.url);
const r = JSON.parse(readFileSync(path, "utf8"));
const failures = [];
let checked = 0;

function median(xs) {
  assert.ok(xs.length && xs.every(Number.isFinite));
  xs.sort((a, b) => a - b);
  return (xs[(xs.length - 1) >> 1] + xs[xs.length >> 1]) / 2;
}
function check(name, before, after, higherIsBetter = false) {
  assert.ok(
    [before, after].every((v) => Number.isFinite(v) && v >= 0),
    name,
  );
  checked++;
  if (
    higherIsBetter
      ? after < before && after * 100 <= before * 95
      : after > before && after * 100 >= before * 105
  )
    failures.push({ name, before, after });
}
function paired(name, rows, value = (x) => x) {
  const measure = (j) => median(rows.map((pair) => value(pair[j])));
  check(name, measure(0), measure(1));
}

assert.deepEqual(r.pairedSampleOrder, ["baseline", "release"]);
assert.deepEqual(r.parity, { moods: 15, cards: 2328, scores: 1150 });
assert.equal(r.generatorWorkloads.length, 6);
for (const row of r.generatorWorkloads) {
  for (const metric of ["medianMs", "p95Ms"])
    check(row.name + " " + metric, row.baseline[metric], row.candidate[metric]);
}
for (const key of ["generatorPackage", "generatorBinary", "generatorAdapters"])
  for (const metric of ["rawBytes", "gzipBytes", "brotliBytes"])
    check(
      key + " " + metric,
      r[key].baseline[metric],
      r[key].candidate[metric],
    );
const { baseline, candidate } = r.generatorMemory;
check(
  "generator high water",
  baseline.linearMemoryHighWaterBytes,
  candidate.linearMemoryHighWaterBytes,
);
assert.equal(candidate.liveSessions, 0);
for (const name of Object.keys(r.gzipBytes[0]))
  check(name, r.gzipBytes[0][name], r.gzipBytes[1][name]);
if (r.coldResponseBytes) {
  const [previous, , release] = r.coldResponseBytes.data;
  assert.deepEqual(previous.seed, release.seed);
  assert.equal(previous.total.length, 14);
  assert.equal(release.total.length, 14);
  check("Fresh server bytes", median(previous.total), median(release.total));
  for (const group of r.lighthouse) {
    assert.equal(group.length, 14);
    for (const test of group) {
      assert.equal(
        test.transfers.reduce((n, [, bytes]) => n + bytes, 0),
        test.metrics["preview-transfer-bytes"],
      );
    }
  }
  const { full } = r.offlineUpgrades.chrome;
  for (const engine of ["chrome", "firefox", "webkit"]) {
    const upgrade = r.offlineUpgrades[engine];
    assert.equal(upgrade.partial.downloaded, 0);
    assert.deepEqual(upgrade.full, full);
    assert.deepEqual(upgrade.failedHtmlRetry, full);
    assert.deepEqual(upgrade.failedDictionaryRetry, full);
  }
  check("Optional pack upgrade", full.wholePack, full.gzip);
}
for (const [name, rows] of Object.entries(r.actions)) paired(name, rows);
for (const [cpu, n] of [
  ["1x", 192],
  ["4x", 96],
]) {
  const metrics = Object.entries(r.startup[cpu]);
  assert.equal(metrics.length, 18);
  for (const [name, rows] of metrics) {
    assert.equal(rows.length, n);
    paired(cpu + " " + name, rows);
    paired(
      cpu + " mobile " + name,
      rows.filter((_, i) => i % 4 < 2),
    );
    paired(
      cpu + " desktop " + name,
      rows.filter((_, i) => i % 4 >= 2),
    );
  }
}
for (const stage of ["fresh", "Figma", "Claude", "board"])
  for (const metric of [
    "total",
    "heap",
    "native",
    "buffers",
    "nodes",
    "jsEventListeners",
  ])
    paired(
      stage + " " + metric,
      r.retainedMemoryBytes,
      (run) => run[stage][metric],
    );
for (const kind of ["categories", "metrics"])
  for (const name of Object.keys(r.lighthouse[0][0][kind])) {
    const values = r.lighthouse.map((runs) =>
      median(runs.map((run) => run[kind][name])),
    );
    check("Lighthouse " + name, values[0], values[1], kind === "categories");
  }
for (const [key, times] of Object.entries(r.isolated.dictionary4096Ms))
  check("Dictionary " + key, ...times);
for (const key of ["fits", "suggestions"]) {
  const rows = r.bloodControl.flatMap((session) => session.times[key]);
  paired(
    "Blood " + key,
    rows.map((row) => [row[0], row[3]]),
  );
}
console.log(
  JSON.stringify(
    { bundle: r.bundleID, checked, limitPercent: 5, failures },
    null,
    2,
  ),
);
if (failures.length) process.exitCode = 1;
