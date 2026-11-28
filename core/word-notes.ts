// Blind Claude Opus 5.5 judgments, 2026-11-28. See docs/v2/taste-review.md.
// Provisional associations, not human ratings, legal checks, or training labels.
export const WORD_NOTES: Record<string, { note: string; tension: string }> = {
  lephoma: {
    note: "The soft ph and open ending may feel gentle, but -oma also appears in medical words such as lymphoma.",
    tension:
      "Soft sound can coexist with an unwanted medical association; do not let a pleasant palette hide it.",
  },
  chumana: {
    note: "Open vowels and repeated soft sounds may feel warm. Chum can suggest friendship or fishing bait.",
    tension:
      "A friendly reading is only one possibility; cultural or personal-name associations need checking.",
  },
  vocaran: {
    note: "May suggest vocal or vocation, with a harder central c sound.",
    tension:
      "VOH-ka-ran and voh-KAR-an shift the emphasis and possible associations.",
  },
  gatovon: {
    note: "G and T give a bouncy attack. Spanish gato means cat, while von may evoke a German name.",
    tension:
      "Sturdy rhythm can also read as comic or playful, depending on the listener.",
  },
  tisakea: {
    note: "The vowel-heavy sequence can feel light, but tee-sa-KAY-a and tih-SAH-kee-uh are different readings.",
    tension:
      "Airiness comes with uncertain stress and a longer spoken rhythm than the spelling might suggest.",
  },
  livisat: {
    note: "Liv may feel lively; the clipped sat ending can evoke satellite or technical products.",
    tension:
      "An energetic opening and a technical ending need not suggest the same identity.",
  },
  myleros: {
    note: "L and R create flow; Eros may suggest mythology. Myel-like sounds can also evoke medical vocabulary.",
    tension:
      "A mythic or sensual reading can compete with a clinical one, depending on pronunciation.",
  },
  lazanor: {
    note: "Z and the nor ending may feel like a fantasy name; lazy, lasagna or Lazarus are other possible echoes.",
    tension:
      "A dramatic reading can coexist with mundane or comic associations.",
  },
  clerfi: {
    note: "May suggest clear, hi-fi or Wi-Fi; also clerk and clerical work.",
    tension:
      "Clarity and compactness can coexist with a slightly awkward “rf” transition.",
  },
  lumora: {
    note: "May suggest lumen and aurora; a soft, dreamy impression.",
    tension:
      "Pleasant flowing sounds can also feel familiar or interchangeable.",
  },
  kivex: {
    note: "The ending resembles “vex”, meaning to annoy.",
    tension:
      "Sharp energy may also read as cold or hostile. KEE-vex and KIH-vex differ.",
  },
  velora: {
    note: "May suggest velour, velocity or cycling through “velo”.",
    tension:
      "Smoothness and elegance coexist with a familiar invented-name pattern.",
  },
  bronta: {
    note: "May bring to mind bronze, Brontë or brontosaurus.",
    tension: "Sturdy and substantial may also feel blunt or heavy.",
  },
  numi: {
    note: "May suggest “new me” or numbers. Existing-name familiarity could change the response.",
    tension: "Soft and friendly can also read as small, cute or childish.",
  },
  tarka: {
    note: "Cultural and linguistic associations may outweigh a sound-only reading.",
    tension:
      "Punchy sounds and an open ending pull toward both force and openness.",
  },
  sovel: {
    note: "May resemble novel, sober or shovel, depending on the listener.",
    tension: "SOH-vel and SOV-el change the balance of roundedness and weight.",
  },
  mireli: {
    note: "May suggest a personal name or mirror; “mire” is another possible association.",
    tension:
      "Gentle, flowing sound comes with uncertain stress and pronunciation.",
  },
  zekto: {
    note: "May suggest sector, ecto- or a technical product.",
    tension: "Fast and angular can also feel cold or forced.",
  },
  solace: {
    note: "The ordinary English meaning suggests comfort, often after distress.",
    tension: "Warmth and quiet reassurance can coexist with grief or loss.",
  },
  poison: {
    note: "The ordinary English meaning suggests danger and toxicity; some contexts add glamour or transgression.",
    tension:
      "Its relatively rounded sounds do not remove its strongly negative meaning.",
  },
};
