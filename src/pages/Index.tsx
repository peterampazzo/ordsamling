import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import { Search, BookOpen, ArrowDownAZ, Clock, Plus, Upload, Brain, X, Filter, Settings as SettingsIcon, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { CloudSyncIndicator } from "@/components/CloudSyncIndicator";
import { StreakRing } from "@/components/StreakRing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, PageFooter } from "@/components/layout";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { useLexicon } from "@/hooks/useLexicon";
import { AddEntryForm } from "@/components/AddEntryForm";
import { LexisCard } from "@/components/LexisCard";
import { SettingsDialog } from "@/components/SettingsDialog";
import { useGoogleSheets } from "@/hooks/useGoogleSheets";
import type { LexisEntry } from "@/hooks/useLexicon";
import { ENTRY_TYPES, entryTypeLabel, stripInfinitiveMarker, type EntryType } from "@/lib/lexicon";
import { loadBoxStates, pickDue } from "@/lib/quizHistory";
import { findLexiconIssues } from "@/lib/lexiconHealth";
import { useExtraLanguages } from "@/hooks/useVisibleLanguages";
import { updateAppBadge } from "@/lib/appBadge";

const sortKey = (e: LexisEntry): string => {
  const da = e.type === "verb" ? stripInfinitiveMarker(e.danish, "da") : e.danish;
  const en = e.type === "verb" ? stripInfinitiveMarker(e.english, "en") : e.english;
  return da || en || "";
};
import { t } from "@/i18n";

type SortMode = "newest" | "alpha";

const sortEntries = (entries: LexisEntry[], mode: SortMode) => {
  const sorted = [...entries];
  switch (mode) {
    case "newest":
      return sorted.sort((a, b) => b.createdAt - a.createdAt);
    case "alpha":
      return sorted.sort((a, b) => sortKey(a).localeCompare(sortKey(b), "da"));
  }
};

const SORT_OPTIONS: { value: SortMode; labelKey: string; descKey: string; icon: typeof Clock }[] = [
  { value: "newest", labelKey: "index.sortNewest", descKey: "index.sortNewestDesc", icon: Clock },
  { value: "alpha", labelKey: "index.sortAlpha", descKey: "index.sortAlphaDesc", icon: ArrowDownAZ },
];

const Index = ({ demo = false }: { demo?: boolean }) => {
  const {
    entries,
    allEntries,
    search,
    setSearch,
    addEntry,
    updateEntry,
    deleteEntry,
    findMatches,
    findLinkedWords,
    isLoading,
    isSaving,
  } = useLexicon({ demo });
  const { syncState, connect, disconnect, syncNow } = useGoogleSheets();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Focus management for the Add Entry dialog
  const addTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [sort, setSort] = useState<SortMode>("alpha");
  const [filterOpen, setFilterOpen] = useState(false);
  const [typeFilters, setTypeFilters] = useState<Set<EntryType>>(new Set());
  const [reviewOnly, setReviewOnly] = useState(false);
  // demo prop is the source of truth — no sessionStorage flag needed

  // Task 7.1 — focus management for the Add Entry dialog
  // On open: move focus to the first input; on close: return focus to the trigger button
  useEffect(() => {
    if (addFormOpen) {
      // Use requestAnimationFrame to ensure the dialog is rendered before focusing
      const raf = requestAnimationFrame(() => {
        const input = document.getElementById("add-entry-danish") as HTMLInputElement | null;
        input?.focus();
      });
      return () => cancelAnimationFrame(raf);
    } else {
      // Return focus to the trigger button that opened the dialog
      addTriggerRef.current?.focus();
    }
  }, [addFormOpen]);

  const toggleTypeFilter = (type: EntryType) => {
    setTypeFilters((prev) => {
      const next = new Set(prev);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  };

  const extraLanguages = useExtraLanguages();
  const issues = useMemo(() => findLexiconIssues(allEntries, extraLanguages), [allEntries, extraLanguages]);

  const filtered = useMemo(
    () => entries.filter(
      (e) =>
        e.id === editingId ||
        ((typeFilters.size === 0 || typeFilters.has(e.type)) && (!reviewOnly || issues.has(e.id))),
    ),
    [entries, typeFilters, reviewOnly, issues, editingId],
  );
  const activeFilterCount = typeFilters.size + (reviewOnly ? 1 : 0);

  const sorted = useMemo(() => sortEntries(filtered, sort), [filtered, sort]);

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});
  // Property: focus restoration after LexisCard delete (WCAG 2.4.3)
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const handleDelete = useCallback(
    async (id: string) => {
      const currentIds = sorted.map((e) => e.id);
      const idx = currentIds.indexOf(id);
      const fallbackId =
        idx >= 0 ? (currentIds[idx + 1] ?? currentIds[idx - 1] ?? null) : null;
      await deleteEntry(id);
      // Defer to next frame so the deleted card has unmounted.
      requestAnimationFrame(() => {
        if (fallbackId && cardRefs.current[fallbackId]) {
          cardRefs.current[fallbackId]?.focus();
        } else {
          addTriggerRef.current?.focus();
        }
      });
    },
    [sorted, deleteEntry],
  );

  const groups = useMemo(() => {
    if (sort !== "alpha") return null;
    const map = new Map<string, LexisEntry[]>();
    for (const e of sorted) {
      const word = sortKey(e).trim();
      const ch = word.charAt(0).toLocaleUpperCase("da");
      const letter = /[A-ZÆØÅ]/.test(ch) ? ch : "#";
      if (!map.has(letter)) map.set(letter, []);
      map.get(letter)!.push(e);
    }
    return Array.from(map.entries());
  }, [sorted, sort]);

  const ALPHABET = useMemo(
    () => ["A","B","C","D","E","F","G","H","I","J","K","L","M","N","O","P","Q","R","S","T","U","V","W","X","Y","Z","Æ","Ø","Å"],
    [],
  );
  const presentLetters = useMemo(
    () => new Set(groups?.map(([l]) => l) ?? []),
    [groups],
  );

  const jumpTo = (letter: string) => {
    const el = sectionRefs.current[letter];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const dueCount = useMemo(
    () => (demo ? 0 : pickDue(loadBoxStates(), allEntries.map((e) => e.id)).length),
    [allEntries, demo],
  );
  const weekCount = useMemo(
    () => allEntries.filter((e) => Date.now() - e.createdAt < 7 * 24 * 60 * 60 * 1000).length,
    [allEntries],
  );

  // Keep the installed-PWA icon badge in sync with the due-word count.
  useEffect(() => {
    updateAppBadge(demo ? 0 : dueCount);
  }, [dueCount, demo]);

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        srHeading={t("index.title")}
        actions={
          <>
            <span className="text-xs text-muted-foreground tabular-nums mr-1" title={t("common.wordCount", { count: allEntries.length })}>
              {t("common.wordCount", { count: allEntries.length })}
            </span>
            {!demo && (
              <>
                <StreakRing />
                <CloudSyncIndicator
                  status={syncState.status}
                  lastSyncAt={syncState.lastSyncAt}
                  onClick={async () => {
                    const result = await syncNow();
                    if (result.ok === true) {
                      const changed = result.added + result.updated + result.removed;
                      if (changed === 0) {
                        toast.success(t("sync.pull.upToDate"));
                      } else {
                        toast.success(
                          t("sync.pull.pulled", {
                            added: result.added,
                            updated: result.updated,
                            removed: result.removed,
                          }),
                        );
                      }
                      return;
                    }
                    if (result.reason === "session_expired") {
                      toast.error(t("sync.pull.sessionExpired"));
                    } else if (result.reason === "error") {
                      toast.error(t("sync.pull.failed"));
                    }
                  }}
                />

                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => setSettingsOpen(true)}
                  aria-label={t("settings.title")}
                >
                  <SettingsIcon className="h-4 w-4" />
                </Button>
              </>
            )}
          </>
        }
        subRow={
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0" data-tour="list">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" aria-hidden />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("common.search")}
                  className="h-9 pl-9 pr-8 text-sm"
                  aria-label={t("index.searchLabel")}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                    aria-label={t("common.clearSearch")}
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
              {demo ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="shrink-0" data-tour="quiz">
                      <Button type="button" size="sm" variant="outline" className="shrink-0 h-9 w-9 p-0 opacity-50" disabled aria-label={t("index.quizLabel")}>
                        <Brain className="h-4 w-4" />
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{t("demo.addDisabled")}</TooltipContent>
                </Tooltip>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="shrink-0 h-9 w-9 p-0"
                  asChild
                  aria-label={t("index.quizLabel")}
                >
                  <Link to="/quiz">
                    <Brain className="h-4 w-4" />
                  </Link>
                </Button>
              )}
              {demo ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="shrink-0">
                      <Button type="button" size="sm" variant="outline" className="shrink-0 h-9 w-9 p-0 opacity-50" disabled aria-label={t("index.importLabel")}>
                        <Upload className="h-4 w-4" />
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{t("demo.addDisabled")}</TooltipContent>
                </Tooltip>
              ) : (
                <Button type="button" size="sm" variant="outline" className="shrink-0 h-9 w-9 p-0" asChild aria-label={t("index.importLabel")}>
                  <Link to="/import">
                    <Upload className="h-4 w-4" />
                  </Link>
                </Button>
              )}
              {demo ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="shrink-0" data-tour="add">
                      <Button
                        type="button"
                        size="sm"
                        className="shrink-0 gap-1.5 h-9 px-3 opacity-50"
                        disabled
                        aria-label={t("index.addWord")}
                      >
                        <Plus className="h-4 w-4" />
                        <span className="hidden sm:inline">{t("common.add")}</span>
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>{t("demo.addDisabled")}</TooltipContent>
                </Tooltip>
              ) : (
                <Button
                  ref={addTriggerRef}
                  type="button"
                  size="sm"
                  className="shrink-0 gap-1.5 h-9 px-3"
                  onClick={() => setAddFormOpen(true)}
                  disabled={isSaving}
                  aria-haspopup="dialog"
                  aria-expanded={addFormOpen}
                  aria-label={t("index.addWord")}
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("common.add")}</span>
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider shrink-0 mr-0.5">
                  {t("common.sort")}
                </span>
                {SORT_OPTIONS.map(({ value, labelKey, descKey, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSort(value)}
                    aria-pressed={sort === value}
                    title={t(descKey)}
                    className={`flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-full border transition-colors ${
                      sort === value
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "bg-secondary/80 text-secondary-foreground border-border hover:border-primary/40"
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" aria-hidden />
                    {t(labelKey)}
                  </button>
                ))}
              </div>

              <Popover open={filterOpen} onOpenChange={setFilterOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-haspopup="true"
                    aria-expanded={filterOpen}
                    className={`flex items-center gap-1 px-2.5 py-1 text-[11px] rounded-full border transition-colors ${
                      activeFilterCount > 0
                        ? "bg-primary text-primary-foreground border-primary shadow-sm"
                        : "bg-secondary/80 text-secondary-foreground border-border hover:border-primary/40"
                    }`}
                  >
                    <Filter className="h-3 w-3 shrink-0" aria-hidden />
                    {t("common.filter")}
                    {activeFilterCount > 0 && (
                      <span className="ml-0.5 bg-primary-foreground/20 rounded-full px-1.5 text-[10px]">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-48 p-2">
                  <div className="space-y-1">
                    {ENTRY_TYPES.map((type) => (
                      <label
                        key={type}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-md hover:bg-accent cursor-pointer text-sm"
                      >
                        <Checkbox
                          checked={typeFilters.has(type)}
                          onCheckedChange={() => toggleTypeFilter(type)}
                        />
                        <span className="capitalize">{entryTypeLabel(type)}</span>
                      </label>
                    ))}
                    {(issues.size > 0 || reviewOnly) && (
                      <label className="flex items-center gap-2 px-2 py-1.5 mt-1 border-t border-border rounded-md hover:bg-accent cursor-pointer text-sm">
                        <Checkbox
                          checked={reviewOnly}
                          onCheckedChange={(checked) => setReviewOnly(checked === true)}
                        />
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                        <span>{t("index.needsReview", { count: issues.size })}</span>
                      </label>
                    )}
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setTypeFilters(new Set());
                          setReviewOnly(false);
                        }}
                        className="w-full text-xs text-muted-foreground hover:text-foreground text-center py-1 mt-1 border-t border-border"
                      >
                        {t("common.clear")}
                      </button>
                    )}
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          </div>
        }
      />

      {addFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("index.addWord")}
          className="fixed inset-0 z-50 flex h-[100dvh] w-full flex-col bg-background"
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
            <div className="mx-auto w-full max-w-3xl">
              <AddEntryForm
                onAdd={addEntry}
                onCancel={() => setAddFormOpen(false)}
                onEdit={(id) => {
                  setEditingId(id);
                  setAddFormOpen(false);
                }}
                findMatches={findMatches}
                disabled={isSaving}
              />
            </div>
          </div>
        </div>
      )}
      <main id="main" className="max-w-3xl mx-auto px-3 sm:px-4 py-6 sm:py-8">
        {!demo && !isLoading && (dueCount > 0 || weekCount > 0) && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-sm text-foreground">
              {dueCount > 0
                ? t("index.dueWords", { count: dueCount })
                : t("index.weekWords", { count: weekCount })}
            </p>
            <div className="flex gap-2">
              {dueCount > 0 && (
                <Button asChild size="sm" className="gap-1.5">
                  <Link to="/quiz?quick=due">
                    <Brain className="h-4 w-4" aria-hidden />
                    {t("index.practiceNow")}
                  </Link>
                </Button>
              )}
              {weekCount > 0 && (
                <Button asChild size="sm" variant="outline" className="gap-1.5">
                  <Link to="/quiz?quick=week">{t("index.weekPractice")}</Link>
                </Button>
              )}
            </div>
          </div>
        )}
        {isLoading ? (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-base">{t("index.loadingWords")}</p>
          </div>
        ) : sorted.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            {allEntries.length === 0 ? (
              <div className="flex flex-col items-center">
                <BookOpen className="h-10 w-10 mb-3 opacity-30" aria-hidden />
                <p className="text-base">{t("index.noWordsYet")}</p>
                {demo ? (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <span className="mt-4 inline-block">
                        <Button type="button" size="lg" className="gap-2 opacity-50" disabled>
                          <Plus className="h-4 w-4" />
                          {t("index.addFirstWord")}
                        </Button>
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{t("demo.addDisabled")}</TooltipContent>
                  </Tooltip>
                ) : (
                  <Button
                    type="button"
                    size="lg"
                    className="mt-4 gap-2"
                    onClick={() => {
                      addTriggerRef.current = null; // no specific trigger for empty-state button
                      setAddFormOpen(true);
                    }}
                    aria-haspopup="dialog"
                  >
                    <Plus className="h-4 w-4" />
                    {t("index.addFirstWord")}
                  </Button>
                )}
                {!demo && (
                  <Link
                    to="/import"
                    className="mt-3 text-sm text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
                  >
                    {t("index.orImportList")}
                  </Link>
                )}
              </div>
            ) : (
              <p>
                {t("common.noResults", {
                  query: search || [
                    ...[...typeFilters].map(entryTypeLabel),
                    ...(reviewOnly ? [t("index.needsReview", { count: issues.size })] : []),
                  ].join(", "),
                })}
              </p>
            )}
          </div>
        ) : sort === "alpha" && groups ? (
          <>
            <nav
              aria-label="Jump to letter"
              className="sticky top-[140px] z-20 -mx-3 sm:-mx-4 mb-3 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 border-b border-border"
            >
              <div className="flex gap-px px-2 sm:px-3 py-1.5 overflow-x-auto no-scrollbar">
                {ALPHABET.map((l) => {
                  const has = presentLetters.has(l);
                  return (
                    <button
                      key={l}
                      type="button"
                      disabled={!has}
                      onClick={() => jumpTo(l)}
                      className={cn(
                        "h-5 min-w-[18px] px-0.5 text-[10px] font-mono tabular-nums rounded transition-colors shrink-0",
                        has
                          ? "text-foreground hover:bg-primary hover:text-primary-foreground"
                          : "text-muted-foreground/30 cursor-default",
                      )}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            </nav>
            <div className="space-y-6">
              {groups.map(([letter, items]) => (
                <section
                  key={letter}
                  ref={(el) => { sectionRefs.current[letter] = el; }}
                  aria-label={`Section ${letter}`}
                  className="scroll-mt-[190px]"
                >
                  <h2 className="sticky top-[170px] z-10 bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75 font-serif text-lg text-muted-foreground py-1 mb-1.5 border-b border-border tracking-wider">
                    {letter}
                  </h2>
                  <div className="space-y-3">
                    {items.map((entry) => (
                      <div
                        key={entry.id}
                        ref={(el) => { cardRefs.current[entry.id] = el; }}
                        tabIndex={-1}
                        className="outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-lg"
                      >
                        <LexisCard
                          entry={entry}
                          onUpdate={updateEntry}
                          onDelete={handleDelete}
                          linkedWords={findLinkedWords(entry)}
                          startEditing={editingId === entry.id}
                          onEditingDone={() => setEditingId(null)}
                          issues={issues.get(entry.id)}
                          disabled={isSaving}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </>
        ) : (
          <div className="space-y-3">
            {sorted.map((entry) => (
              <div
                key={entry.id}
                ref={(el) => { cardRefs.current[entry.id] = el; }}
                tabIndex={-1}
                className="outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-lg"
              >
                <LexisCard
                  entry={entry}
                  onUpdate={updateEntry}
                  onDelete={handleDelete}
                  linkedWords={findLinkedWords(entry)}
                  startEditing={editingId === entry.id}
                  onEditingDone={() => setEditingId(null)}
                  issues={issues.get(entry.id)}
                  disabled={isSaving}
                />
              </div>
            ))}
          </div>
        )}
      </main>
      <SettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        entries={allEntries}
        syncState={syncState}
        onConnect={connect}
        onDisconnect={disconnect}
        onRetrySync={syncNow}
      />

      <PageFooter />
    </div>
  );
};

export default Index;
