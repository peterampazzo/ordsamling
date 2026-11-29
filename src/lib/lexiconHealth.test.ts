import { describe, expect, it } from "vitest";
import type { LexisEntry } from "@/lib/lexicon";
import { findEntryIssues, findLexiconIssues } from "@/lib/lexiconHealth";

function entry(overrides: Partial<LexisEntry>): LexisEntry {
  return {
    id: overrides.danish ?? "id",
    danish: "",
    english: "",
    notes: "",
    type: "word",
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe("findEntryIssues", () => {
  it("accepts clean entries", () => {
    expect(findEntryIssues(entry({ danish: "gå", type: "verb", translations: { it: "andare" }, grammar: { present: "går", past: "gik", perfect: "er gået" } }))).toEqual([]);
    expect(findEntryIssues(entry({ danish: "synes", type: "verb", grammar: { present: "synes" } }))).toEqual([]);
    expect(findEntryIssues(entry({ danish: "skulle", type: "verb", grammar: { present: "skal", past: "skulle" } }))).toEqual([]);
    expect(findEntryIssues(entry({ danish: "sidde", type: "verb", translations: { it: "sedersi" } }))).toEqual([]);
    expect(findEntryIssues(entry({ danish: "rejse sig", type: "verb", translations: { fr: "se lever", it: "alzarsi" } }))).toEqual([]);
    expect(findEntryIssues(entry({ danish: "glæde sig til", type: "verb", translations: { it: "non vedere l'ora di" } }))).toEqual([]);
    expect(findEntryIssues(entry({ danish: "forsinket", type: "adjective", grammar: { neuter: "forsinket", definite: "forsinkede" } }))).toEqual([]);
    expect(findEntryIssues(entry({ danish: "København", english: "Copenhagen", type: "noun" }))).toEqual([]);
  });

  it("flags a capitalised first word", () => {
    expect(findEntryIssues(entry({ danish: "Orkester", type: "noun", grammar: { singularDefinite: "orkestret" } }))).toContain("capitalized");
    expect(findEntryIssues(entry({ danish: "Stolt", type: "adjective" }))).toContain("capitalized");
    expect(findEntryIssues(entry({ danish: "I virkeligheden", type: "expression" }))).toContain("capitalized");
  });

  it("flags verbs saved in an inflected form", () => {
    expect(findEntryIssues(entry({ danish: "går", type: "verb" }))).toContain("inflectedVerb");
    expect(findEntryIssues(entry({ danish: "taget", type: "verb" }))).toContain("inflectedVerb");
    expect(findEntryIssues(entry({ danish: "ændrede", type: "verb", grammar: { present: "ændrer", past: "ændrede" } }))).toContain("inflectedVerb");
  });

  it("flags adjectives saved in the neuter form", () => {
    expect(findEntryIssues(entry({ danish: "vigtigt", type: "adjective" }))).toContain("inflectedAdjective");
    expect(findEntryIssues(entry({ danish: "smukt", type: "adjective", grammar: { neuter: "smukt", definite: "smukke" } }))).toContain("inflectedAdjective");
  });

  it("flags underscores, wrong perfect forms, noun translations and sentences", () => {
    expect(findEntryIssues(entry({ danish: "købe_ind", type: "verb" }))).toContain("underscore");
    expect(findEntryIssues(entry({ danish: "svare", type: "verb", grammar: { perfect: "har svarede" } }))).toEqual(["perfectForm"]);
    expect(findEntryIssues(entry({ danish: "sove", type: "verb", translations: { it: "sonno" } }))).toEqual(["translationNotVerb"]);
    expect(findEntryIssues(entry({ danish: "sove", type: "verb", translations: { it: "sonno" } }), new Set(), [])).toEqual([]);
    expect(findEntryIssues(entry({ danish: "han havde købt en fin taske til sin mor", type: "expression" }))).toEqual(["sentence"]);
  });
});

describe("findLexiconIssues", () => {
  it("uses sibling adjectives to spot neuter forms and skips clean entries", () => {
    const issues = findLexiconIssues([
      entry({ id: "a", danish: "kort", type: "adjective" }),
      entry({ id: "b", danish: "smuk", type: "adjective" }),
      entry({ id: "c", danish: "smukt", type: "adjective" }),
    ]);
    expect([...issues.keys()]).toEqual(["c"]);
  });
});
