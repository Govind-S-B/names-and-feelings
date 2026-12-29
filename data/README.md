# Data

Three kinds of data feed the engine. `scripts/build-prior.ts` turns all of them
into `core/prior.json`; nothing here is loaded at run time except the dictionary.

## Registration sample

`registered-sample.tsv`: 29,165 generated spellings (6–8 letters, raw proposals
from every mood) and whether the `.com` had NS records when sampled on
13 November 2026 (`1` delegated or present without delegation, `0` NXDOMAIN).
Collected by `scripts/sample-registrations.ts` over public DNS-over-HTTPS at
about ten queries per second; no RDAP. It is a training signal for what
registered names look like. It is not an availability record and goes stale.

## Blind judgments

`teacher-judgments.tsv`: name, intended mood, batch label, judged mood, quality
1–5, round. 4,450 judgments from ten blind rounds, made by fresh LLM instances
using `scripts/eval/judge-prompt.md`. Rounds 1–6 offered seven moods; rounds
8–11 offered 16–18 while the palette was curated, so they include moods that
were later retired. Batch labels: `base` is the v1 engine;
the rest are development builds of v2. These train the teacher layer.

`teacher-heldout.tsv`: rounds 7 and 12, the same format. Each was judged after
a retrain and is kept out of training so the published results stay checkable.

These are a model's readings of names, not listener data.

## Pronunciation data

`cmudict.bin` contains all 126,052 words and their ordered alternate readings from
CMUdict, distributed under [its BSD-style license](cmudict-LICENSE.txt).
The bundled source SHA-256 is
`81917843c7f44ce2b094ac63873c2c7a4cf802040792c455ba3ca406891c3d22`.
The original upstream source is https://github.com/cmusphinx/cmudict.

To update deliberately, download an upstream `cmudict.dict` outside this tree, then:

```sh
node scripts/pack-dictionary.mjs /path/to/cmudict.dict
npm test
```

The format starts with `BNE2`, a 32-bit little-endian JSON header length and
the UTF-8 header. Each block of 32 words has two 16-bit little-endian lengths
in the index, one for each of the separate word and pronunciation streams.
Each record begins with a five-bit shared prefix length. The first record
in each block has a zero prefix. Word suffixes are printable ASCII.
Pronunciation suffixes use phone IDs offset by 64, with bit five of the
prefix byte marking alternate readings. Binary search compares the block
heads and expands only the matching block.

`tests/dictionary-golden.json` freezes a SHA-256 of every expanded word/reading
from the independent Python reference. Updating upstream data requires explicitly
reviewing that fixture change. The raw upstream file and the old JSON encoding
are not duplicated in this repository.
