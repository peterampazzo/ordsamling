import { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Pencil, Trash2, Check, X, Link, ChevronDown, MoreVertical, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { LexisEntry } from "@/hooks/useLexicon";
import { ENTRY_TYPES, entryTypeLabel, entryTypePillClass, pruneGrammar, displayDanish, displayEnglish, stripInfinitiveMarker, type EntryType } from "@/lib/lexicon";
import { GrammarDisplay, GrammarFields } from "@/components/EntryGrammar";
import type { EntryIssue } from "@/lib/lexiconHealth";
import { t } from "@/i18n";
import { useExtraLanguages } from "@/hooks/useVisibleLanguages";
import { getLanguageLabel } from "@/lib/settings";

interface Props {
  entry: LexisEntry;
  onUpdate: (
    id: string,
    updates: Partial<Omit<LexisEntry, "id" | "createdAt">> & { grammar?: LexisEntry["grammar"] | null },
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  linkedWords: LexisEntry[];
  startEditing?: boolean;
  onEditingDone?: () => void;
  disabled?: boolean;
  /** Likely data problems to show on the card (see findLexiconIssues). */
  issues?: EntryIssue[];
}

const SWIPE_PX = 72;
const MOBILE_STRIP_W = "5.5rem";

export function LexisCard({ entry, onUpdate, onDelete, linkedWords, startEditing = false, onEditingDone, disabled = false, issues }: Props) {
  const [editing, setEditing] = useState(startEditing);
  const [draft, setDraft] = useState(entry);
  const prevStartEditing = useRef(false);

  useEffect(() => {
    if (startEditing && !prevStartEditing.current) {
      setDraft(entry);
      setEditing(true);
    }
    if (!startEditing && prevStartEditing.current) {
      setEditing(false);
    }
    prevStartEditing.current = startEditing;
  }, [startEditing, entry]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [swipeOpen, setSwipeOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const extraLangs = useExtraLanguages();

  useEffect(() => {
    if (editing) setSwipeOpen(false);
  }, [editing]);

  useEffect(() => {
    const mql = window.matchMedia("(min-width: 640px)");
    const onChange = () => {
      if (mql.matches) setSwipeOpen(false);
    };
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  const startEdit = () => {
    setDraft(entry);
    setEditing(true);
  };

  const confirmDelete = async () => {
    setIsDeleting(true);
    try {
      await onDelete(entry.id);
      setDeleteDialogOpen(false);
      setSwipeOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current == null) return;
    const x = e.changedTouches[0].clientX;
    const dx = touchStartX.current - x;
    if (dx > SWIPE_PX) setSwipeOpen(true);
    else if (dx < -SWIPE_PX) setSwipeOpen(false);
    touchStartX.current = null;
  };

  const save = async () => {
    setIsSubmitting(true);

    try {
      const prunedGrammar = pruneGrammar(draft.grammar);
      const cleaned: Record<string, string> = {};
      for (const [c, v] of Object.entries(draft.translations ?? {})) {
        const t = v?.trim();
        if (t) cleaned[c] = t;
      }
      await onUpdate(entry.id, {
        danish: draft.type === "verb" ? stripInfinitiveMarker(draft.danish, "da") : draft.danish,
        english: draft.type === "verb" ? stripInfinitiveMarker(draft.english, "en") : draft.english,
        translations: Object.keys(cleaned).length > 0 ? cleaned : undefined,
        notes: draft.notes,
        type: draft.type,
        grammar: prunedGrammar === undefined ? null : prunedGrammar,
      });
      setEditing(false);
      onEditingDone?.();
    } finally {
      setIsSubmitting(false);
    }
  };

  const cancel = () => {
    setEditing(false);
    onEditingDone?.();
  };

  if (editing) {
    return (
      <div className="rounded-lg border border-ring/30 bg-card p-3 shadow-sm space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {ENTRY_TYPES.map((et) => (
            <button
              key={et}
              type="button"
              onClick={() =>
                setDraft((d) => (d.type === et ? d : { ...d, type: et, grammar: {} }))
              }
              disabled={disabled || isSubmitting}
              className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                draft.type === et
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-secondary-foreground border-border hover:border-primary/40"
              }`}
            >
              {entryTypeLabel(et)}
            </button>
          ))}
        </div>
        <div className="space-y-1">
          <span className="sr-only">{t("directions.danish")}</span>
          <div className="relative">
            {draft.type === "verb" && (
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base font-medium text-muted-foreground italic">
                at
              </span>
            )}
            <Input
              value={draft.type === "verb" ? stripInfinitiveMarker(draft.danish, "da") : draft.danish}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  danish: draft.type === "verb" ? stripInfinitiveMarker(e.target.value, "da") : e.target.value,
                })
              }
              autoFocus
              disabled={disabled || isSubmitting}
              className={`text-base font-medium ${draft.type === "verb" ? "pl-9" : ""}`}
              placeholder={draft.type === "verb" ? "spise, gå, lære…" : t("addEntry.danishPlaceholder")}
            />
          </div>
        </div>
        <GrammarFields type={draft.type} value={draft.grammar ?? {}} onChange={(g) => setDraft({ ...draft, grammar: g })} disabled={disabled || isSubmitting} />
        <div className="rounded-md border border-border bg-muted/25 p-2.5 space-y-2">
          <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">{t("lexisCard.translations")}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <span className="text-[10px] font-medium text-lang-en uppercase tracking-wider">{t("lexisCard.english")}</span>
              <div className="relative mt-0.5">
                {draft.type === "verb" && (
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground italic">
                    to
                  </span>
                )}
                <Input
                  value={draft.type === "verb" ? stripInfinitiveMarker(draft.english, "en") : draft.english}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      english: draft.type === "verb" ? stripInfinitiveMarker(e.target.value, "en") : e.target.value,
                    })
                  }
                  disabled={disabled || isSubmitting}
                  className={draft.type === "verb" ? "pl-9" : ""}
                />
              </div>
            </div>
            {extraLangs.map((code) => (
              <div key={code}>
                <span className="text-[10px] font-medium text-lang-it uppercase tracking-wider">{getLanguageLabel(code)}</span>
                <Input
                  value={draft.translations?.[code] ?? ""}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      translations: { ...(draft.translations ?? {}), [code]: e.target.value },
                    })
                  }
                  disabled={disabled || isSubmitting}
                  className="mt-0.5"
                />
              </div>
            ))}
          </div>
        </div>
        <Textarea value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} rows={2} disabled={disabled || isSubmitting} />
        <div className="flex gap-2 justify-end pt-0.5">
          <Button size="sm" variant="ghost" onClick={cancel} disabled={isSubmitting}><X className="h-4 w-4" /></Button>
          <Button size="sm" onClick={() => void save()} disabled={disabled || isSubmitting}><Check className="h-4 w-4" /></Button>
        </div>
      </div>
    );
  }

  const translationBlock = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
      <div>
        <span className="text-[10px] font-medium text-lang-en uppercase tracking-wider">{t("lexisCard.english")}</span>
        <p lang="en" className="text-muted-foreground leading-snug break-words">{displayEnglish(entry) || "—"}</p>
      </div>
      {extraLangs.map((code) => (
        <div key={code}>
          <span className="text-[10px] font-medium text-lang-it uppercase tracking-wider">{getLanguageLabel(code)}</span>
          <p className="text-muted-foreground leading-snug break-words">{entry.translations?.[code] || "—"}</p>
        </div>
      ))}
    </div>
  );

  const actionStrip = (
    <div
      className="flex flex-row h-11 shrink-0 divide-x divide-border border-l border-border bg-muted"
      style={{ width: MOBILE_STRIP_W, minWidth: MOBILE_STRIP_W }}
    >
      <button
        type="button"
        className="flex flex-1 min-w-0 h-full items-center justify-center text-muted-foreground hover:bg-muted-foreground/10 hover:text-foreground active:bg-muted-foreground/15 disabled:opacity-50"
        disabled={disabled}
        aria-label={t("common.edit")}
        onClick={() => {
          setSwipeOpen(false);
          startEdit();
        }}
      >
        <Pencil className="h-4 w-4" />
      </button>
      <button
        type="button"
        className="flex flex-1 min-w-0 h-full items-center justify-center text-destructive hover:bg-destructive/10 active:bg-destructive/15 disabled:opacity-50"
        disabled={disabled}
        aria-label={t("common.delete")}
        onClick={() => {
          setSwipeOpen(false);
          setDeleteDialogOpen(true);
        }}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );

  return (
    <div className="group/card relative rounded-lg border border-border bg-card shadow-sm hover:shadow-md transition-shadow overflow-hidden" aria-busy={isSubmitting || isDeleting || disabled}>
      <div className="absolute top-1.5 right-1.5 z-40 hidden sm:block opacity-0 pointer-events-none group-hover/card:opacity-100 group-hover/card:pointer-events-auto group-focus-within/card:opacity-100 group-focus-within/card:pointer-events-auto transition-opacity">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground" disabled={disabled} aria-label={t("common.actions")}>
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem
              onSelect={() => {
                startEdit();
              }}
            >
              <Pencil className="mr-2 h-4 w-4" />
              {t("common.edit")}
            </DropdownMenuItem>
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onSelect={() => {
                setDeleteDialogOpen(true);
              }}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              {t("common.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div
        className={cn(
          "grid items-start transition-transform duration-200 ease-out will-change-transform touch-pan-y sm:touch-auto",
          "max-sm:w-[calc(100%+5.5rem)] max-sm:grid-cols-[1fr_5.5rem] sm:w-full sm:grid-cols-1",
          swipeOpen ? "max-sm:-translate-x-[5.5rem]" : "translate-x-0",
          "sm:translate-x-0",
        )}
      >
        <div className="min-w-0" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <details className="group/detailsCard block w-full min-w-0 min-h-0">
            <summary className="list-none cursor-pointer select-none px-3 py-1.5 sm:pr-11 flex flex-nowrap items-center gap-2 min-w-0 rounded-none hover:bg-muted/30 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background max-sm:min-h-11 [&::-webkit-details-marker]:hidden">
              <span lang="da" className="min-w-0 flex-1 text-left text-base sm:text-lg font-semibold text-foreground leading-tight tracking-tight truncate">
                {displayDanish(entry) || "—"}
              </span>
              <span
                className={cn(
                  "shrink-0 text-[9px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded leading-none",
                  entryTypePillClass(entry.type),
                )}
              >
                {entryTypeLabel(entry.type)}
              </span>
              {issues && issues.length > 0 && (
                <AlertTriangle
                  className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                  aria-label={t("lexisCard.issuesLabel")}
                  role="img"
                />
              )}
              <ChevronDown
                className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open/detailsCard:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="border-t border-border bg-muted/15 px-3 py-2.5 space-y-3">
              {issues && issues.length > 0 && (
                <div className="rounded-md border border-amber-300/70 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                  <p className="font-medium">{t("lexisCard.issuesLabel")}</p>
                  <ul className="mt-0.5 list-disc pl-4">
                    {issues.map((issue) => (
                      <li key={issue}>{t(`health.${issue}`)}</li>
                    ))}
                  </ul>
                </div>
              )}
              <GrammarDisplay type={entry.type} grammar={entry.grammar} />
              {translationBlock && (
                <div>
                  <p className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground mb-1.5">{t("lexisCard.translations")}</p>
                  {translationBlock}
                </div>
              )}
              {(entry.notes || linkedWords.length > 0) && (
                <div className="pt-2 border-t border-border/80 space-y-1.5">
                  {entry.notes && <p className="text-sm text-muted-foreground italic leading-snug">{entry.notes}</p>}
                  {linkedWords.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <Link className="h-3 w-3 text-muted-foreground shrink-0" aria-hidden />
                      {linkedWords.map((w) => (
                        <span key={w.id} className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
                          {w.danish || w.english}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </details>
        </div>
        <div className="min-w-0 sm:hidden">{actionStrip}</div>
      </div>

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (!open && isDeleting) return;
          setDeleteDialogOpen(open);
        }}
      >
        <AlertDialogContent className="max-w-[min(100%,24rem)]">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("lexisCard.deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("lexisCard.deleteDescription", { word: entry.danish || entry.english || "dette opslag" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{t("common.cancel")}</AlertDialogCancel>
            <Button variant="destructive" disabled={disabled || isDeleting} onClick={() => void confirmDelete()}>
              {isDeleting ? t("common.deleting") : t("common.delete")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
