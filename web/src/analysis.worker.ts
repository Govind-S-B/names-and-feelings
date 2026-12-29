import { loadRuntime } from "./runtime";
import { MoodSpace } from "../../core/generator";
import {
  nameSearch,
  fitSpelling,
  firstSearchFit,
} from "../../core/name-search";
import {
  report,
  fitProfiles,
  installGridSolver,
  parseSpelling,
  spellingPhoneSequence,
} from "../../core/inverter";
import {
  readReference,
  setDictionaryLoader,
  installDictionary,
} from "../../core/pronunciation";
import { accelerator } from "./blood-rank";
import { suggest, installSearchKernel } from "../../core/substitutions";
setDictionaryLoader(async () => {
  const response = await fetch(
    new URL("../../data/cmudict.bin", import.meta.url),
  );
  if (!response.ok)
    throw new Error(
      "The pronunciation dictionary is not available offline yet. Supply ARPABET or an unsegmented engine reading.",
    );
  installDictionary(new Uint8Array(await response.arrayBuffer()));
});
// Start both downloads together. A blocked or unsupported secondary module
// leaves the original algorithms active and can be retried on the next query.
let ready: Promise<void> | undefined;
function loadAnalysis() {
  return (ready ??= Promise.all([
    loadRuntime(),
    fetch(new URL("../../engine/rank.wasm", import.meta.url)).then(
      async (response) => {
        if (!response.ok) throw Error("Analysis module unavailable");
        return WebAssembly.instantiate(await response.arrayBuffer());
      },
    ),
  ])
    .then(([runtime, module]) => {
      const { solve, search } = accelerator(module.instance, runtime);
      installGridSolver(solve);
      installSearchKernel(search);
    })
    .catch(() => {
      ready = undefined;
    }));
}
self.onmessage = async (event: MessageEvent) => {
  const { id, mode, word, reading, phones, seed, count, boundaries } =
    event.data;
  try {
    if (mode === "judge") await loadRuntime();
    else await Promise.all([loadRuntime(), loadAnalysis()]);
    let result;
    if (mode === "exact-fit") {
      // Fitting an engine spelling has no pronunciation dependency.
      // Only parsing failures may fall back to the pronunciation path.
      let parsed;
      try {
        parsed = parseSpelling(word);
      } catch {
        parsed = undefined;
      }
      result = parsed ? { fit: fitSpelling(parsed), reference: word } : null;
    } else if (mode === "quick-fit") {
      result = await firstSearchFit(word, event.data.phones);
    } else if (mode === "discovery") {
      result = await nameSearch(word, event.data.phones);
    } else if (mode === "fit-search") {
      result = fitSpelling(parseSpelling(word));
    } else if (mode === "judge") {
      const space = new MoodSpace({
        ...event.data.settings,
        length: word.length,
      });
      try {
        result = space.judge(word);
      } finally {
        space.dispose();
      }
    } else if (mode === "inverter") {
      result = spellingFit(word);
    } else if (mode === "name") {
      if (phones) {
        result = await report(word, undefined, phones, seed);
        if (boundaries?.length) {
          result.candidates = [];
          result.gaps.push(
            "Explicit syllable boundaries are not represented by the generator; only vowel-group count is.",
          );
        }
      } else {
        try {
          result = spellingFit(word);
        } catch {
          result = await report(word, undefined, undefined, seed);
        }
      }
    } else if (mode === "substitutions")
      result = suggest(await readReference(word, reading, phones), word, count);
    else result = await report(word, reading, phones, seed);
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: (error as Error).message });
  }
};

function spellingFit(word: string) {
  const parsed = parseSpelling(word),
    fits = fitProfiles(parsed);
  return {
    parsed,
    phones: spellingPhoneSequence(parsed),
    fits: fits.slice(0, 10),
    nearest_recipe: fits[0][2],
    note: "Most probable mood, then integer dial-grid fits regularized toward that mood's recipe; not recovered original settings.",
  };
}
