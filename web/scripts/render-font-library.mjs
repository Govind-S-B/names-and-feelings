import { chromium } from "playwright";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const fonts = JSON.parse(await readFile("core/font-library.json", "utf8"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_PATH ||
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1320, height: 1220 },
  });
  await page.goto(process.env.BASE_URL || "http://127.0.0.1:5188/");
  await page.locator("#try-clerfi").waitFor();
  const loaded = await page.evaluate(async (fonts) => {
    const instances = [
      ...new Set(
        fonts.flatMap((f) => [
          `${f.weight} 36px "${f.display}"`,
          `400 16px "${f.body}"`,
        ]),
      ),
    ];
    return Promise.all(
      instances.map(async (spec) => ({
        spec,
        loaded: (await document.fonts.load(spec)).some(
          (face) => face.status === "loaded",
        ),
      })),
    );
  }, fonts);
  assert.ok(
    loaded.every((f) => f.loaded),
    JSON.stringify(loaded.filter((f) => !f.loaded)),
  );
  await mkdir("docs/v2/screenshots", { recursive: true });
  for (let i = 0; i < fonts.length; i += 12) {
    await page.evaluate(
      ({ batch, number }) => {
        document.body.innerHTML = `<main style="max-width:none;padding:28px;font:14px Inter;background:#f7f6f2"><h1 style="font:24px Inter;margin-bottom:20px">Free type library · ${number}/5 · Latin specimens</h1><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:18px">${batch.map((f) => `<article style="background:white;border:1px solid #ddd;border-radius:12px;padding:22px;height:270px"><header style="font:14px Inter;color:#444">${f.display === "Funnel" ? "Funnel Display" : f.display} ${f.weight} + ${f.body}</header><div style="font-family:'${f.display}';font-weight:${f.weight};font-size:40px;font-variant-ligatures:none;margin:15px 0 10px;line-height:1.2">Vocaran</div><div style="font-family:'${f.display}';font-weight:${f.weight};font-size:25px;margin-bottom:14px">Tisakea · Aa 0O Iil</div><p style="font:400 16px '${f.body}';margin:0 0 12px">Chumana. A new possibility.</p><p style="font:12px Inter;line-height:1.5;color:#555">${f.tags.join(" · ")}</p></article>`).join("")}</div></main>`;
      },
      { batch: fonts.slice(i, i + 12), number: i / 12 + 1 },
    );
    await page.screenshot({
      path: `docs/v2/screenshots/fonts-${String(i / 12 + 1).padStart(2, "0")}.png`,
      fullPage: true,
    });
  }
  await writeFile(
    "docs/v2/font-verification.json",
    JSON.stringify(
      {
        pairings: fonts.length,
        families: new Set(fonts.flatMap((f) => [f.display, f.body])).size,
        loaded,
      },
      null,
      2,
    ) + "\n",
  );
  console.log(
    `${fonts.length} pairings rendered; ${loaded.length} font instances loaded.`,
  );
} finally {
  await browser.close();
}
