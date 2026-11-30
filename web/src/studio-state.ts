import { readConfig, validConfig, validateSettings, type SearchConfig, type Preferences, type Preset } from "../../core/workbench";
import type { LookupOptions } from "../../lookup/engine";
import { validateMix, type FeelingMix } from "../../core/feelings";
import { validFeedback, type FeedbackMap } from "../../core/taste";
import { validatePhones } from "../../core/pronunciation";
import { type Settings } from "../../core/profile";
import type { DomainRow } from "../../lookup/store";
import { nameFrom } from "./name-row";
import { readIdentity, validIdentity, type Identity } from "../../core/identity";

export interface Entry {
  name: string;
  phones?: string[];
  source?: string;
  domain?: DomainRow;
  identity?: Identity;
}
export interface Collection {
  id: string;
  title: string;
  createdAt: number;
  items: Entry[];
  settings?: Settings;
  page: number;
  count?: number;
  checked: boolean;
  exhausted?: boolean;
  startPage?: number;
  filtered?: boolean;
  refresh?: boolean;
  lookup?: LookupOptions;
  reference?: string;
  referenceInput?: string;
}
export interface Interpretation {
  feelings: FeelingMix;
  note: string;
}
export interface StudioState {
  version: 2;
  collections: Collection[];
  feedback: FeedbackMap;
  interpretations: Record<string, Interpretation>;
  savedIdentities?: Identity[];
  preferences?: Preferences;
  draft?: SearchConfig;
  presets?: Preset[];
}
export const emptyState = (): StudioState => ({
  version: 2,
  collections: [],
  feedback: {},
  interpretations: {},
  savedIdentities: [],
});
export function collectionFromText(
  text: string,
  title = "Imported names",
): Collection {
  if (text.length > 1000000) throw new Error("Use a list smaller than 1 MB.");
  const lines = text
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (/^domain,status,source,checked_at_utc$/i.test(lines[0] ?? ""))
    lines.shift();
  const names = new Map<string, Entry>();
  for (const line of lines) {
    const raw = line
      .split(",")[0]
      .replace(/^"|"$/g, "")
      .replace(/\.com$/i, "");
    const n = nameFrom(raw);
    if (!/^[\p{L}\p{N} -]+$/u.test(n.name))
      throw new Error(
        "Use one plain name or .com domain per line, or a CSV export.",
      );
    names.set(n.name.toLowerCase(), { name: n.name });
  }
  if (!names.size || names.size > 10000)
    throw new Error("Import between 1 and 10,000 names.");
  // Imported CSV availability can be stale; a fresh check supplies trusted evidence.
  return {
    id: crypto.randomUUID(),
    title: title.slice(0, 120),
    createdAt: Date.now(),
    items: [...names.values()],
    page: 0,
    checked: false,
  };
}
export function readState(value: unknown): StudioState {
  try {
    const state = structuredClone(value) as StudioState;
    if(state.draft !== undefined) state.draft=readConfig(state.draft);
    if(state.presets !== undefined) for(const preset of state.presets) preset.config=readConfig(preset.config);
    const saved = new Map<string, Identity>();
    for (const value of state.savedIdentities ?? []) {
      const identity = readIdentity(value);
      if (!saved.has(identity.id)) saved.set(identity.id, identity);
    }
    state.savedIdentities = [...saved.values()];
    for (const collection of state.collections)
      for (const entry of collection.items)
        if (entry.identity !== undefined) entry.identity = readIdentity(entry.identity);
    if (!validState(state)) throw new Error("This is not a valid backup. Nothing was imported.");
    return state;
  } catch {
    throw new Error("This is not a valid backup. Nothing was imported.");
  }
}
export function validState(value: unknown): value is StudioState {
  try {
    const s = value as StudioState;
    if (
      !s ||
      s.version !== 2 ||
      !validFeedback(s.feedback) ||
      !Array.isArray(s.collections) ||
      s.collections.length > 500 ||
      !s.interpretations ||
      typeof s.interpretations !== "object" ||
      Array.isArray(s.interpretations) ||
      Object.keys(s.interpretations).length > 10000
    )
      return false;
    if(s.preferences !== undefined && (!s.preferences || typeof s.preferences!=='object' || Array.isArray(s.preferences) || typeof s.preferences.autoLoad!=='boolean' || typeof s.preferences.randomOnStart!=='boolean')) return false;
    if(s.draft !== undefined && !validConfig(s.draft)) return false;
    if(s.presets !== undefined) {
      if(!Array.isArray(s.presets) || s.presets.length>100 || new Set(s.presets.map(p=>p.id)).size!==s.presets.length) return false;
      for(const p of s.presets) {
        if(!p || typeof p.id!=='string' || p.id.length>100 || typeof p.name!=='string' || !p.name.trim() || p.name.length>80) return false;
        if(!validConfig(p.config)) return false;
      }
    }
    const ids = new Set<string>();
    if (
      s.savedIdentities !== undefined &&
      (!Array.isArray(s.savedIdentities) ||
        s.savedIdentities.length > 10000 ||
        !s.savedIdentities.every(validIdentity) ||
        new Set(s.savedIdentities.map((i) => i.id)).size !==
          s.savedIdentities.length)
    )
      return false;
    for (const c of s.collections) {
      if (
        !c ||
        typeof c.id !== "string" ||
        c.id.length > 100 ||
        ids.has(c.id) ||
        typeof c.title !== "string" ||
        c.title.length > 120 ||
        !Number.isFinite(c.createdAt) ||
        !Array.isArray(c.items) ||
        c.items.length > 10000 ||
        !Number.isSafeInteger(c.page) ||
        c.page < 0 ||
        typeof c.checked !== "boolean" ||
        (c.exhausted !== undefined && typeof c.exhausted !== "boolean")
      )
        return false;
      ids.add(c.id);
      if (c.settings !== undefined) {
        if (!Number.isInteger(c.count) || c.count! < 1 || c.count! > 100)
          return false;
        validateSettings(c.settings);
        readConfig({settings:c.settings,count:c.count,page:c.startPage ?? 1,checked:c.checked,
          filtered:c.filtered ?? true,refresh:c.refresh ?? false,lookup:c.lookup ?? {}});
      }
      for(const key of ['reference','referenceInput'] as const)
        if(c[key] !== undefined && (typeof c[key] !== 'string' || !c[key]!.trim() || c[key]!.length>80)) return false;
      if(c.referenceInput !== undefined && !c.reference) return false;
      const names = new Set<string>();
      for (const item of c.items) {
        if (
          item.identity !== undefined &&
          (!validIdentity(item.identity) ||
            item.identity.name !== item.name ||
            item.phones?.join(" ") !== item.identity.phones.join(" "))
        )
          return false;
        if (typeof item.name !== "string") return false;
        const n = nameFrom(item.name),
          key = n.name.toLowerCase();
        if (names.has(key)) return false;
        names.add(key);
        if (item.phones) validatePhones(item.phones);
        if (
          item.source !== undefined &&
          (typeof item.source !== "string" || item.source.length > 160)
        )
          return false;
        if (
          item.domain &&
          (!n.domain ||
            item.domain.domain !== n.domain ||
            !["registered", "possibly available"].includes(
              item.domain.status,
            ) ||
            !["rdap", "dns", "cache", "saved"].includes(item.domain.source) ||
            !Number.isFinite(item.domain.checkedAt))
        )
          return false;
      }
    }
    for (const [key, i] of Object.entries(s.interpretations)) {
      if (
        key.length > 500 ||
        !i ||
        typeof i.note !== "string" ||
        i.note.length > 2000
      )
        return false;
      validateMix(i.feelings);
    }
    return true;
  } catch {
    return false;
  }
}

export function collectionConfig(c: Collection): SearchConfig {
  if(!c.settings) throw new Error('This collection was imported, not generated.');
  return readConfig({settings:c.settings,count:c.count ?? 24,page:c.startPage ?? 1,checked:c.checked,
    filtered:c.filtered ?? true,refresh:c.refresh ?? false,lookup:c.lookup ?? {}});
}
