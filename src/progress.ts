/**
 * Per-series reading state, stored through the storage adapter.
 *
 * Shape (one key per series, `progress:<series-slug>`):
 *   {
 *     states: { "<chapter-slug>": { state: "opened" | "read", at: <ms> }, ... },
 *     scroll: { "<chapter-slug>": <0..1 ratio>, ... }
 *   }
 *
 * A chapter without an entry is unseen. The Phase 5.1 format
 * (`{ read: { slug: timestamp }, scroll: { slug: ratio } }`) is migrated on
 * read: read chapters stay read and chapters with a saved position become
 * opened. Older or unknown shapes resolve to an empty state instead of throwing.
 */
import type { Chapter, Series } from "./types";
import { storage } from "./storage";
import { clamp, isRecord } from "./util";

export type ChapterState = "opened" | "read";
export type ChapterStateOrUnseen = ChapterState | "unseen";

export interface ChapterEntry {
  state: ChapterState;
  /** When the state was recorded (0 for migrated entries without a timestamp). */
  at: number;
}

export interface SeriesReadingState {
  states: Record<string, ChapterEntry>;
  scroll: Record<string, number>;
}

const stateKey = (seriesSlug: string): string => `progress:${seriesSlug}`;

function numberMap(value: unknown): Record<string, number> {
  if (!isRecord(value)) return {};

  const map: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "number" && Number.isFinite(entry)) map[key] = entry;
  }
  return map;
}

function parseEntry(value: unknown): ChapterEntry | null {
  if (!isRecord(value)) return null;
  if (value.state !== "opened" && value.state !== "read") return null;

  const at = typeof value.at === "number" && Number.isFinite(value.at) ? value.at : 0;
  return { state: value.state, at };
}

function parseStates(value: unknown): Record<string, ChapterEntry> {
  const states: Record<string, ChapterEntry> = {};
  if (!isRecord(value)) return states;

  for (const [slug, entry] of Object.entries(value)) {
    const parsed = parseEntry(entry);
    if (parsed) states[slug] = parsed;
  }
  return states;
}

export function getReadingState(seriesSlug: string): SeriesReadingState {
  const value = storage.get<unknown>(stateKey(seriesSlug), null);
  if (!isRecord(value)) return { states: {}, scroll: {} };

  if (isRecord(value.states)) {
    return { states: parseStates(value.states), scroll: numberMap(value.scroll) };
  }

  // Phase 5.1: read timestamps + saved scroll ratios.
  if (isRecord(value.read)) {
    const scroll = numberMap(value.scroll);
    const states: Record<string, ChapterEntry> = {};

    for (const [slug, at] of Object.entries(value.read)) {
      if (typeof at === "number" && Number.isFinite(at)) {
        states[slug] = { state: "read", at };
      }
    }
    for (const slug of Object.keys(scroll)) {
      if (!(slug in states)) states[slug] = { state: "opened", at: 0 };
    }

    // Persist the migration once, so the old shape does not linger.
    saveState(seriesSlug, { states, scroll });
    return { states, scroll };
  }

  return { states: {}, scroll: {} };
}

function saveState(seriesSlug: string, state: SeriesReadingState): void {
  storage.set(stateKey(seriesSlug), state);
}

export function getChapterState(seriesSlug: string, chapterSlug: string): ChapterStateOrUnseen {
  return getReadingState(seriesSlug).states[chapterSlug]?.state ?? "unseen";
}

/** Marks a chapter as opened. Never downgrades an opened or read chapter. */
export function markChapterOpened(seriesSlug: string, chapterSlug: string): void {
  const state = getReadingState(seriesSlug);
  if (state.states[chapterSlug]) return;

  state.states[chapterSlug] = { state: "opened", at: Date.now() };
  saveState(seriesSlug, state);
}

/** Marks a chapter as read and forgets its saved scroll position. */
export function markChapterRead(seriesSlug: string, chapterSlug: string): void {
  const state = getReadingState(seriesSlug);
  if (state.states[chapterSlug]?.state === "read") return;

  state.states[chapterSlug] = { state: "read", at: Date.now() };
  delete state.scroll[chapterSlug];
  saveState(seriesSlug, state);
}

/** Removes the chapter state and its saved position. */
export function markChapterUnseen(seriesSlug: string, chapterSlug: string): void {
  const state = getReadingState(seriesSlug);
  if (!(chapterSlug in state.states) && !(chapterSlug in state.scroll)) return;

  delete state.states[chapterSlug];
  delete state.scroll[chapterSlug];
  saveState(seriesSlug, state);
}

/**
 * Manual toggle: read -> unseen, anything else -> read.
 * Returns the resulting state.
 */
export function toggleChapterRead(seriesSlug: string, chapterSlug: string): ChapterStateOrUnseen {
  if (getChapterState(seriesSlug, chapterSlug) === "read") {
    markChapterUnseen(seriesSlug, chapterSlug);
    return "unseen";
  }

  markChapterRead(seriesSlug, chapterSlug);
  return "read";
}

/** Silent scroll position for a chapter that is not read yet. */
export function saveScrollRatio(seriesSlug: string, chapterSlug: string, ratio: number): void {
  const state = getReadingState(seriesSlug);
  if (state.states[chapterSlug]?.state === "read") return;

  state.scroll[chapterSlug] = clamp(ratio, 0, 1);
  saveState(seriesSlug, state);
}

/** Saved ratio for a chapter that is not read, or null when there is nothing. */
export function getScrollRatio(seriesSlug: string, chapterSlug: string): number | null {
  const state = getReadingState(seriesSlug);
  if (state.states[chapterSlug]?.state === "read") return null;

  const ratio = state.scroll[chapterSlug];
  return typeof ratio === "number" ? clamp(ratio, 0, 1) : null;
}

export interface ContinueTarget {
  chapter: Chapter;
  /** True when the highest read chapter is the last one of the series. */
  upToDate: boolean;
}

/**
 * Chapter to open from "Continuar": the one after the highest read chapter by
 * series order. Opened chapters do not affect this. With nothing read it opens
 * the first chapter; when the last chapter is read the series is up to date and
 * that last chapter is opened.
 */
export function getContinueTarget(series: Series): ContinueTarget | null {
  const lastIndex = series.chapters.length - 1;
  if (lastIndex < 0) return null;

  const { states } = getReadingState(series.slug);
  let highest = -1;
  series.chapters.forEach((chapter, index) => {
    if (states[chapter.slug]?.state === "read" && index > highest) highest = index;
  });

  if (highest < 0) {
    const first = series.chapters[0];
    return first ? { chapter: first, upToDate: false } : null;
  }

  if (highest >= lastIndex) {
    const last = series.chapters[lastIndex];
    return last ? { chapter: last, upToDate: true } : null;
  }

  const next = series.chapters[highest + 1];
  return next ? { chapter: next, upToDate: false } : null;
}
