import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import {
  FEELINGS,
  generatedImpression,
  impression,
  feelingFit,
  mixToSettings,
  validateMix,
} from "../core/feelings";
import { generate } from "../core/generator";
import { soundEvidence } from "../core/sound-evidence";
import { assumedReading } from "../core/reading";
import { paletteFor, paletteChecks, contrast, luminance, paletteRecommendations } from "../core/palette";
import {
  feedbackFor,
  learnTaste,
  rankByTaste,
  tasteKey,
  validFeedback,
} from "../core/taste";
import {
  emptyState,
  validState,
  collectionFromText,
} from "../web/src/studio-state";
import { sessionId } from "../lookup/store";
import {
  identityFor,
  identityForBoard,
  cycleIdentity,
  type Identity,
  validIdentity,
  identityId,
  identityFeedback,
  identityTaste,
  fontRecommendations,
  FONT_PAIRS,
} from "../core/identity";

test("the curated free library has varied tagged pairs and every font has a local asset", () => {
  assert.equal(FONT_PAIRS.length, 60);
  assert.equal(new Set(FONT_PAIRS.map((f) => f.id)).size, 60);
  assert.ok(new Set(FONT_PAIRS.map((f) => f.tags[0])).size >= 9);
  const css =
    readFileSync(
      new URL("../web/src/font-library.css", import.meta.url),
      "utf8",
    ) + readFileSync(new URL("../web/src/studio.css", import.meta.url), "utf8");
  for (const url of css.matchAll(/url\(["']?\.\/fonts\/([^)'"\s]+)["']?\)/g))
    assert.ok(
      existsSync(new URL(`../web/src/fonts/${url[1]}`, import.meta.url)),
    );
  for (const pair of FONT_PAIRS) {
    validateMix(pair.matches);
    assert.ok(pair.tags.length >= 2);
    assert.ok(css.includes(pair.display));
    assert.ok(css.includes(pair.body));
  }
});

test("identity snapshots preserve name, palette and font; variations remain separate", () => {
  const p = generatedImpression("Lumora"),
    first = identityFor(p, 0),
    second = identityFor(p, 1),
    font = identityFor(p, 0, p.feelings, "precise");
  assert.notEqual(first.id, second.id);
  assert.notEqual(first.id, font.id);
  const state = emptyState();
  state.savedIdentities = [first, second, font];
  const restored = JSON.parse(JSON.stringify(state));
  assert.ok(validState(restored));
  assert.deepEqual(restored.savedIdentities, state.savedIdentities);
  for (const change of [
    (i: any) => (i.fontId = "url(evil)"),
    (i: any) => (i.palette.canvas = "red; color: red"),
    (i: any) => (i.palette.ink = i.palette.canvas),
    (i: any) => (i.phones = ["EVIL"]),
    (i: any) => (i.palette.feelings = ["invented"]),
    (i: any) => (i.variant = -1),
  ]) {
    const bad = structuredClone(first);
    change(bad);
    bad.id = identityId(bad);
    assert.equal(validIdentity(bad), false);
  }
});
test("card cycling changes one component, wraps, and never mutates a saved snapshot", () => {
  const original = identityFor(generatedImpression("Lumora"), 1);
  const saved = structuredClone(original);
  const font = cycleIdentity(original, "font");
  assert.notEqual(font.fontId, original.fontId);
  assert.deepEqual(font.palette, original.palette);
  assert.equal(font.variant, original.variant);
  const palette = cycleIdentity(font, "palette");
  assert.equal(palette.fontId, font.fontId);
  assert.notEqual(palette.palette.canvas + palette.palette.accent, font.palette.canvas + font.palette.accent);
  assert.deepEqual(palette.feelings, original.feelings);
  assert.deepEqual(original, saved);
  assert.ok(validIdentity(font));
  assert.ok(validIdentity(palette));
  let wrapped = original;
  for (let i = 0; i < FONT_PAIRS.length; i++) wrapped = cycleIdentity(wrapped, "font");
  assert.equal(wrapped.id, original.id);
  wrapped = original;
  for (let i = 0; i < paletteRecommendations(original.feelings).length; i++) wrapped = cycleIdentity(wrapped, "palette");
  assert.equal(wrapped.id, original.id);
});
test("type recommendations respond to both desired and avoided qualities", () => {
  assert.equal(fontRecommendations({ crisp: 1, future: 1 })[0].id, "precise");
  assert.equal(
    fontRecommendations({ lyrical: 1, mystic: 0.95 })[0].id,
    "editorial",
  );
  assert.equal(fontRecommendations({ airy: 1, calm: 0.95 })[0].id, "open");
  assert.notEqual(
    fontRecommendations({ playful: 1 })[0].id,
    fontRecommendations({ playful: 0, grounded: 1 })[0].id,
  );
});
test("feedback from long supported references remains valid after backup", () => {
  const p = impression("a".repeat(80), {
    phones: Array(80).fill("IY"),
    source: "supplied",
  });
  assert.ok(validFeedback({ [tasteKey(p.word, p.phones)]: feedbackFor(p, 1) }));
});
test("saved identities seed taste and explicit name passes override their positive signal", () => {
  const a = generatedImpression("Lumora"),
    b = impression("Zekto", assumedReading("Zekto"));
  const saved = [identityFor(a)],
    profile = (i: (typeof saved)[number]) =>
      impression(i.name, { phones: i.phones, source: i.readingSource });
  const feedback = identityFeedback(saved, {}, profile),
    model = identityTaste(saved, feedback);
  assert.equal(model.count, 1);
  assert.ok(model.score(saved[0], a) > model.score(identityFor(b), b));
  const negative = identityFeedback(
    saved,
    { [tasteKey(a.word, a.phones)]: feedbackFor(a, -1) },
    profile,
  );
  assert.equal(negative[tasteKey(a.word, a.phones)].vote, -1);
  assert.ok(
    identityTaste(saved, negative).score(saved[0], a) <
      identityTaste(saved, negative).score(identityFor(b), b),
  );
  assert.equal(identityTaste([], {}).score(identityFor(b), b), 0);
});

test("a word has multiple impressions, independent of its generating intent", () => {
  const p = generatedImpression("Lumora");
  assert.ok(p.feelings.calm > 0.5);
  assert.ok(p.feelings.lyrical > 0.5);
  assert.ok(p.feelings.round > 0.5);
  assert.ok(Object.values(p.feelings).reduce((a, b) => a + b, 0) > 1);
  assert.deepEqual(
    p.feelings,
    impression(p.word, { phones: p.phones, source: "confirmed" }).feelings,
  );
  assert.ok(p.cues.length >= 2);
});
test("word reading supports names outside the spelling grammar and respects supplied sounds", () => {
  const a = impression("Example", {
    phones: ["IH", "G", "Z", "AE", "M", "P", "AH", "L"],
    source: "supplied",
  });
  assert.equal(a.phones.length, 8);
  assert.ok(a.research.gaps.includes("AH"));
  const round = impression("Sovel", {
    phones: ["S", "OW", "V", "EH", "L"],
    source: "supplied",
  });
  const light = impression("Sovel", {
    phones: ["S", "IY", "V", "EH", "L"],
    source: "supplied",
  });
  assert.notDeepEqual(round.feelings, light.feelings);
  assert.deepEqual(assumedReading("Clerfi").phones, [
    "K",
    "L",
    "ER",
    "F",
    "IY",
  ]);
  assert.throws(() => assumedReading("café"));
});
test("LEX-ICON projection preserves neutral values and signals unsupported coverage", () => {
  const source = soundEvidence(["L", "IY", "M", "OW"]);
  assert.equal(source.coverage, 1);
  assert.deepEqual(source.gaps, []);
  assert.deepEqual(source.extended, []);
  const sharp = source.scales.find((s) => s.dimension === "Sharp-Round")!;
  assert.ok(Math.abs(sharp.score! - (1.00169 * 2) / 4) < 1e-8);
  assert.equal(
    source.scales.find((s) => s.dimension === "Good-Bad")!.leans,
    undefined,
  );
  assert.deepEqual(soundEvidence(["R", "IH", "M", "UW"]).extended, [
    "R",
    "IH",
    "UW",
  ]);
  assert.ok(
    soundEvidence(["JH", "AH", "M"]).scales.every((s) => s.score === null),
  );
});
test("all requested feelings contribute; invalid targets are rejected", () => {
  const p = generatedImpression("Lumora");
  assert.notEqual(
    feelingFit(p.feelings, { calm: 1 }),
    feelingFit(p.feelings, { calm: 1, bold: 1 }),
  );
  assert.equal(
    feelingFit(p.feelings, p.feelings),
    1,
    "a reading reused as a target retains its meaning",
  );
  assert.ok(
    feelingFit(p.feelings, p.feelings) >
      feelingFit(p.feelings, { ...p.feelings, bold: 1 }),
  );
  assert.notEqual(
    feelingFit(p.feelings, { calm: 1 }),
    feelingFit(p.feelings, { calm: 1, bold: 0 }),
    "an explicit zero is not a missing constraint",
  );
  assert.equal(
    mixToSettings({ calm: 0.8, playful: 0.3, bold: 0.2 }).feelingTarget.bold,
    0.2,
  );
  for (const bad of [
    {},
    { calm: 0 },
    { calm: NaN },
    { calm: 2 },
    { banana: 1 },
    [],
  ])
    assert.throws(() => validateMix(bad));
  assert.throws(() => generate({ feelingTarget: { calm: 2 } }, 1));
});
test("changing only the feeling target steers a common proposal pool", () => {
  const options = { mood: "calm", length: 7, seed: 42 };
  const calm = generate({ ...options, feelingTarget: { calm: 1 } }, 30),
    crisp = generate({ ...options, feelingTarget: { crisp: 1 } }, 30);
  const mean = (names: string[], feeling: "calm" | "crisp") =>
    names.reduce((s, n) => s + generatedImpression(n).feelings[feeling], 0) /
    names.length;
  assert.ok(mean(calm, "calm") > mean(crisp, "calm"));
  assert.ok(mean(crisp, "crisp") > mean(calm, "crisp"));
  assert.deepEqual(
    calm,
    generate({ ...options, feelingTarget: { calm: 1 } }, 30),
  );
});
test("cache identity includes every feeling target", async () => {
  const a = await sessionId({
    mood: "calm",
    feelingTarget: { calm: 1, bold: 0.2 },
  });
  assert.equal(
    a,
    await sessionId({ feelingTarget: { bold: 0.2, calm: 1 }, mood: "calm" }),
  );
  assert.notEqual(
    a,
    await sessionId({ mood: "calm", feelingTarget: { calm: 1, bold: 0.3 } }),
  );
});
test("actual sRGB contrast passes for every pair of feelings and 15 variations", () => {
  assert.equal(contrast("#000000", "#FFFFFF"), 21);
  assert.equal(contrast("#ffffff", "#ffffff"), 1);
  assert.throws(() => contrast("red", "#ffffff"));
  for (const f of FEELINGS)
    for (const g of FEELINGS)
      for (let variant = 0; variant < 15; variant++) {
        const p = paletteFor({ [f]: 1, [g]: 0.6 }, variant);
        assert.ok(
          paletteChecks(p).every((c) => c.pass),
          `${f}/${g}/${variant}`,
        );
      }
  assert.deepEqual(paletteFor({ calm: 1 }), paletteFor({ calm: 1 }));
  assert.notDeepEqual(paletteFor({ calm: 1 }), paletteFor({ bold: 1 }));
  assert.notDeepEqual(paletteFor({ calm: 1 }, 0), paletteFor({ calm: 1 }, 1));
});
test("taste ranking has a cold start, learns explicit feedback and never mutates a list", () => {
  const profiles = ["Lumora", "Tektak", "Meluna", "Zekto"].map((word) =>
      impression(word, assumedReading(word)),
    ),
    original = [...profiles];
  assert.deepEqual(
    rankByTaste(profiles, (p) => p, {}),
    profiles,
  );
  const feedback = {
    [tasteKey(profiles[0].word, profiles[0].phones)]: feedbackFor(
      profiles[0],
      1,
      1,
    ),
    [tasteKey(profiles[1].word, profiles[1].phones)]: feedbackFor(
      profiles[1],
      -1,
      2,
    ),
  };
  assert.ok(validFeedback(feedback));
  const ranked = rankByTaste(profiles, (p) => p, feedback);
  assert.equal(ranked[0].word, "Lumora");
  assert.equal(ranked.at(-1)!.word, "Tektak");
  assert.deepEqual(profiles, original);
  assert.equal(learnTaste(feedback).count, 2);
  const positiveOnly = {
    [tasteKey(profiles[0].word, profiles[0].phones)]: feedbackFor(
      profiles[0],
      1,
    ),
  };
  assert.ok(
    learnTaste(positiveOnly).score(profiles[2]) >
      learnTaste(positiveOnly).score(profiles[3]),
  );
  assert.equal(learnTaste(positiveOnly).dislikes, 0);
  delete feedback[tasteKey(profiles[1].word, profiles[1].phones)];
  assert.equal(learnTaste(feedback).dislikes, 0);
});
test("backups round-trip collections and reject malformed names, evidence and feedback", () => {
  const state = emptyState();
  state.collections.push({
    id: "one",
    title: "Calm + playful",
    createdAt: 1,
    page: 1,
    count: 20,
    checked: true,
    settings: { ...mixToSettings({ calm: 1 }), length: 7, seed: 42 },
    items: [
      {
        name: "Lumora",
        domain: {
          domain: "lumora.com",
          status: "possibly available",
          source: "rdap",
          checkedAt: 1,
        },
      },
    ],
  });
  assert.ok(validState(JSON.parse(JSON.stringify(state))));
  const bad = structuredClone(state);
  bad.collections[0].items[0].domain!.domain = "else.com";
  assert.equal(validState(bad), false);
  const invalid = structuredClone(state);
  invalid.collections[0].settings!.feelingTarget = { calm: Infinity };
  assert.equal(validState(invalid), false);
  const duplicate = structuredClone(state);
  duplicate.collections.push(duplicate.collections[0]);
  assert.equal(validState(duplicate), false);
  assert.equal(validFeedback({ malformed: { features: [NaN] } }), false);
});

test("existing CSV and text lists import without claiming stale availability", () => {
  const list = collectionFromText(
    "domain,status,source,checked_at_utc\nnumi.com,possibly available,rdap,2026-01-01\nlumora.com,registered,rdap,2026-01-01\nNumi.com,possibly available,rdap,2026-01-01",
  );
  assert.deepEqual(
    list.items.map((e) => e.name),
    ["Numi", "Lumora"],
  );
  assert.ok(list.items.every((e) => !e.domain));
  assert.throws(() => collectionFromText(""));
  assert.throws(() => collectionFromText("<script>"));
});

test("palette families respect lightness and the whole brief without hash-driven jumps", () => {
  const light = { airy: 1, calm: .9, bold: 0, mystic: 0 };
  const dark = { mystic: 1, lyrical: .8, airy: 0 };
  for (let variant = 0; variant < 36; variant++) {
    assert.ok(luminance(paletteFor(light, variant).canvas) > .65);
    assert.ok(luminance(paletteFor(dark, variant).canvas) < .1);
  }
  const playful = paletteFor({ playful: 1, round: .95 });
  const earthy = paletteFor({ grounded: 1, bold: .8 });
  assert.notEqual(playful.accent, earthy.accent);
});

test("palette changes hold typography; board diversity stays within close word matches", () => {
  const p = generatedImpression("Mironan"), first = identityFor(p);
  const board: Identity[] = [];
  for (let n = 0; n < 24; n++) {
    assert.equal(identityFor(p, n).fontId, first.fontId);
    const next = identityForBoard(p, board);
    assert.ok(validIdentity(next));
    assert.ok(paletteRecommendations(p.feelings).some((palette) => palette.colors[0] === next.palette.canvas && palette.colors[1] === next.palette.accent));
    assert.ok(fontRecommendations(p.feelings).slice(0, 6).some((f) => f.id === next.fontId));
    assert.ok(!["caveat", "kalam", "patrick-hand", "pacifico"].includes(next.fontId), "calm names need playful evidence before using a handwritten face");
    board.push(next);
  }
  assert.ok(new Set(board.map((i) => i.palette.canvas)).size >= 4);
  assert.ok(new Set(board.map((i) => i.fontId)).size >= 3);
  assert.deepEqual(identityForBoard(p, []).palette, first.palette);
});

test("legacy identity snapshots remain readable without regeneration", () => {
  const legacy = JSON.parse(readFileSync(new URL('../docs/v2/legacy-identity-fixture.json', import.meta.url), 'utf8'));
  assert.ok(validIdentity(legacy));
  const restored = JSON.parse(JSON.stringify(legacy));
  assert.deepEqual(restored, legacy);
});

test("firm clusters survive sonorant averaging without changing the research projection", () => {
  const clustered = ["Clangar", "Krundan", "Darvalt"].map(generatedImpression);
  const flowing = generatedImpression("Mironan");
  for (const p of clustered) {
    assert.ok(p.feelings.bold > flowing.feelings.bold + .3);
    assert.ok(p.feelings.grounded > flowing.feelings.grounded + .1);
    assert.ok(p.feelings.lyrical < flowing.feelings.lyrical - .3);
    assert.equal(p.research.source, flowing.research.source);
    assert.match(p.cues.join(' '), /positional adjustment/);
    assert.ok(!/rose|lavender/i.test(identityFor(p).palette.note));
  }
  // Same phoneme inventory, different positions: the source average is invariant,
  // while the designed reading retains the attack of the opening cluster.
  const a = impression('Klana', {phones:['K','L','AA','N','AA'],source:'supplied'});
  const b = impression('Lanak', {phones:['L','AA','N','AA','K'],source:'supplied'});
  for (let n = 0; n < a.research.scales.length; n++)
    assert.ok(Math.abs(a.research.scales[n].score! - b.research.scales[n].score!) < 1e-12);
  assert.ok(a.feelings.bold > b.feelings.bold);
});


test("older taste vectors are refreshed from pronunciation without changing the saved vote", () => {
  const p = generatedImpression("Darvalt"), feedback = feedbackFor(p, 1, 123);
  const stale = {...feedback, features: Array(41).fill(0)};
  const before = structuredClone(stale);
  const key = tasteKey(p.word, p.phones);
  const current = learnTaste({[key]:feedback}), restored = learnTaste({[key]:stale});
  const candidate = generatedImpression("Clangar");
  assert.equal(restored.score(candidate), current.score(candidate));
  assert.equal(restored.reason(candidate), current.reason(candidate));
  assert.deepEqual(stale, before);
});
