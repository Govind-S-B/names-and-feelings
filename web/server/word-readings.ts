import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { access, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { validatePhones } from "../../core/pronunciation";
import { validVisualReading, visualReadingPrompt, visualReadingSchema, type VisualReading } from "../../core/visual-reading";

export interface WordInput { word: string; phones: string[] }
const model = "sonnet";
const executable = process.env.BNE_CLAUDE_PATH || join(homedir(), ".local/bin/claude");
const signature = createHash("sha256").update(visualReadingPrompt + JSON.stringify(visualReadingSchema) + model).digest("hex");
export function validWords(value: unknown): value is WordInput[] {
  if (!Array.isArray(value) || !value.length || value.length > 24) return false;
  try {
    for (const w of value) {
      if (!w || typeof w.word !== "string" || !/^[\p{L}\p{M} '-]{1,80}$/u.test(w.word) || !w.word.trim()) return false;
      validatePhones(w.phones);
    }
    return new Set(value.map(w => JSON.stringify(w))).size === value.length;
  } catch { return false; }
}
export function readWithClaude(words: WordInput[]): Promise<VisualReading[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, ["--print", "--model", model, "--tools", "", "--strict-mcp-config",
      "--mcp-config", '{"mcpServers":{}}', "--disable-slash-commands", "--settings", '{"disableAllHooks":true}',
      "--setting-sources", "user", "--no-session-persistence", "--max-budget-usd", "1.50", "--output-format", "json",
      "--json-schema", JSON.stringify(visualReadingSchema), "--system-prompt", visualReadingPrompt],
      { cwd: tmpdir(), stdio: ["pipe", "pipe", "ignore"] });
    let output = "", expired = false;
    const timer = setTimeout(() => { expired = true; child.kill("SIGKILL"); }, 120_000);
    child.stdout.on("data", chunk => {
      output += chunk;
      if (output.length > 256_000) { expired = true; child.kill("SIGKILL"); }
    });
    child.stdin.on("error", () => {});
    child.on("error", () => { clearTimeout(timer); reject(new Error("Claude could not start. Check the local CLI sign-in.")); });
    child.on("close", code => {
      clearTimeout(timer);
      try {
        if (expired || code !== 0) throw new Error();
        const result = JSON.parse(output);
        if (result.is_error || result.subtype !== "success" || !Array.isArray(result.structured_output?.readings)) throw new Error();
        const usedModel = Object.keys(result.modelUsage ?? {})[0] || model;
        resolve(result.structured_output.readings.map((r: object) => ({ ...r, version: 1, model: usedModel, readAt: Date.now() })));
      } catch { reject(new Error("The word reading did not finish. Your existing identities are unchanged.")); }
    });
    child.stdin.end(JSON.stringify({ names: words }));
  });
}
export function createWordReader(cacheDir: string, run = readWithClaude) {
  let busy = false;
  const file = (word: WordInput) => join(cacheDir, createHash("sha256").update(signature + JSON.stringify(word)).digest("hex") + ".json");
  const matches = (r: unknown, w: WordInput): r is VisualReading => validVisualReading(r) && r.word === w.word && r.phones.join(" ") === w.phones.join(" ");
  return async (words: WordInput[], generate = false) => {
    if (!validWords(words)) throw new Error("Choose between 1 and 24 valid word readings.");
    const readings = await Promise.all(words.map(async w => {
      try { const r = JSON.parse(await readFile(file(w), "utf8")); return matches(r, w) ? r : null; }
      catch { return null; }
    }));
    const missing = words.filter((_, i) => !readings[i]);
    if (!generate || !missing.length) return { readings, missing: missing.length };
    if (busy) throw new Error("A word reading is already running. Try again when it finishes.");
    busy = true;
    try {
      const fresh = await run(missing);
      if (fresh.length !== missing.length || fresh.some((r, i) => !matches(r, missing[i])))
        throw new Error("The reading did not match the requested words. Nothing was changed.");
      await mkdir(cacheDir, { recursive: true });
      for (let i = 0; i < fresh.length; i++) {
        const target = file(missing[i]);
        await writeFile(target + ".tmp", JSON.stringify(fresh[i]), { mode: 0o600 });
        await rename(target + ".tmp", target);
      }
      let i = 0;
      return { readings: readings.map(r => r ?? fresh[i++]), missing: 0 };
    } finally { busy = false; }
  };
}
export function wordReadingsPlugin(cacheDir: string) {
  const read = createWordReader(cacheDir);
  const middleware = async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.split("?")[0] !== "/api/word-readings") return next();
    const send = (status: number, data: object) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(data)); };
    // Local CLI credentials must never become a remotely callable model proxy.
    if (!/^(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(req.headers.host ?? "")) return send(403, { error: "Local access only." });
    if (req.method === "GET") {
      try { await access(executable); send(200, { available: true }); }
      catch { send(200, { available: false }); }
      return;
    }
    if (req.method !== "POST") return send(405, { error: "Use POST." });
    if (req.headers.origin !== `http://${req.headers.host}` || req.headers["content-type"] !== "application/json")
      return send(403, { error: "Same-origin JSON requests only." });
    try {
      let body = "";
      for await (const chunk of req) { body += chunk; if (body.length > 16_384) return send(413, { error: "Batch is too large." }); }
      let data;
      try { data = JSON.parse(body); } catch { return send(400, { error: "Invalid JSON." }); }
      if (!validWords(data.words) || typeof data.generate !== "boolean") return send(400, { error: "Invalid word batch." });
      send(200, await read(data.words, data.generate));
    } catch (e) { send(502, { error: e instanceof Error && /reading|Claude/.test(e.message) ? e.message : "The reading is unavailable. Your identities are unchanged." }); }
  };
  return { name: "local-word-readings", configureServer(server: { middlewares: { use: (m: typeof middleware) => void } }) { server.middlewares.use(middleware); } };
}
