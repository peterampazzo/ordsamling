import { entryKey, lowercaseLeadingWord, type LexisEntry } from "@/lib/lexicon";

export type EntryIssue =
  | "capitalized"
  | "inflectedVerb"
  | "inflectedAdjective"
  | "underscore"
  | "perfectForm"
  | "translationNotVerb"
  | "sentence";

export const ENTRY_ISSUES: readonly EntryIssue[] = [
  "capitalized",
  "inflectedVerb",
  "inflectedAdjective",
  "underscore",
  "perfectForm",
  "translationNotVerb",
  "sentence",
] as const;

/** Infinitive endings per extra language; languages not listed are not checked. */
const INFINITIVE_PATTERNS: Record<string, RegExp> = {
  // fare, sedersi, prendersela; "aver luogo"-style truncated forms
  it: /^(?:\S*(?:are|ere|ire|rre)|\S*(?:ar|er|ir|r)(?:si|ci|ne|sene|sela|la|lo|li|le|mi|ti|vi)|aver|esser|far)$/i,
  es: /^\S*(?:ar|er|ir)(?:se)?$/i,
  fr: /^\S*(?:er|ir|re|oir)$/i,
};

const SENTENCE_MIN_WORDS = 7;

function firstWord(value: string): string {
  return value.trim().split(/\s+/)[0] ?? "";
}

/**
 * Danish infinitives end in a vowel (gå, tro, spise). A consonant ending means a
 * present (går), participle (taget) or imperative (husk) form, except
 * deponent verbs in -s (synes, lykkes).
 */
function looksInflectedVerb(entry: LexisEntry): boolean {
  const head = firstWord(entry.danish).split("_")[0].toLowerCase();
  if (!head) return false;
  const g = entry.grammar;
  const past = firstWord(g?.past ?? "").toLowerCase();
  const ownForms = [g?.present, g?.perfect?.trim().split(/\s+/)[1]].map((f) => firstWord(f ?? "").toLowerCase());
  // Modal verbs share infinitive and past (skulle, kunne); weak pasts end in -ede.
  if ((ownForms.includes(head) || (past === head && head.endsWith("ede"))) && !head.endsWith("s")) return true;
  return !/[aeiouyæøå]$/.test(head) && !head.endsWith("s");
}

/** Neuter -t forms (vigtigt, smukt) saved instead of the common form (vigtig, smuk). */
function looksInflectedAdjective(entry: LexisEntry, adjectiveKeys: Set<string>): boolean {
  const word = entry.danish.trim().toLowerCase();
  if (word.includes(" ") || !word.endsWith("t")) return false;
  if (word.endsWith("igt") || adjectiveKeys.has(word.slice(0, -1))) return true;
  const definite = entry.grammar?.definite?.trim().toLowerCase();
  // Participles in -et (forsinket → forsinkede) keep the t in every form.
  return Boolean(definite) && !word.endsWith("et") && !definite!.startsWith(word);
}

function isCapitalized(value: string): boolean {
  const v = value.trim();
  return v.length > 1 && (lowercaseLeadingWord(v) !== v || /^I\s/.test(v));
}

/** `languages` limits the translation check to enabled extra languages; omit it to check all. */
export function findEntryIssues(
  entry: LexisEntry,
  adjectiveKeys: Set<string> = new Set(),
  languages?: readonly string[],
): EntryIssue[] {
  const issues: EntryIssue[] = [];
  const hasInflections = Boolean(
    entry.grammar?.singularDefinite || entry.grammar?.pluralIndefinite || entry.grammar?.present,
  );
  if (isCapitalized(entry.danish) && (entry.type !== "noun" || hasInflections)) issues.push("capitalized");
  if (entry.type === "verb" && looksInflectedVerb(entry)) issues.push("inflectedVerb");
  if (entry.type === "adjective" && looksInflectedAdjective(entry, adjectiveKeys)) issues.push("inflectedAdjective");
  if (entry.danish.includes("_")) issues.push("underscore");
  if (entry.type === "verb" && /^(?:har|er)\s+\S+ede\b/i.test(entry.grammar?.perfect?.trim() ?? "")) {
    issues.push("perfectForm");
  }
  if (entry.type === "verb") {
    for (const [code, value] of Object.entries(entry.translations ?? {})) {
      if (languages && !languages.includes(code)) continue;
      const pattern = INFINITIVE_PATTERNS[code];
      const first = (value.split(/[,/;]/)[0] ?? "").trim().replace(/^(?:(?:non|no|ne|se)\s+|s')/i, "");
      if (pattern && first && !pattern.test(firstWord(first))) {
        issues.push("translationNotVerb");
        break;
      }
    }
  }
  if (entry.danish.trim().split(/\s+/).length >= SENTENCE_MIN_WORDS) issues.push("sentence");
  return issues;
}

/** Entries with at least one likely data problem, keyed by entry id. */
export function findLexiconIssues(entries: LexisEntry[], languages?: readonly string[]): Map<string, EntryIssue[]> {
  const adjectiveKeys = new Set(entries.filter((e) => e.type === "adjective").map((e) => entryKey(e)));
  const out = new Map<string, EntryIssue[]>();
  for (const entry of entries) {
    const issues = findEntryIssues(entry, adjectiveKeys, languages);
    if (issues.length > 0) out.set(entry.id, issues);
  }
  return out;
}
