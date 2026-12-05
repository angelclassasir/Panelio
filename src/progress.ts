/**
 * Per-series reading state, stored through the storage adapter.
 *
 * Shape (one key per series, `progress:<series-slug>`):
 *   {
 *     read:   { "<chapter-slug>": <timestamp ms>, ... },
 *     scroll: { "<chapter-slug>": <0..1 ratio>, ... }
 *   }
 *
 * The previous format (a single last chapter + page) is ignored on purpose:
 * unknown shapes resolve to an empty state instead of throwing.
 */
import type { Chapter, Series } from "./types";
import { storage } from "./storage";
import { clamp, isRecord } from "./util";

export interface SeriesReadingState {
  /** Chapter slug -> time it was marked as read. */
  read: Record<string, number>;
  /** Chapter slug -> scroll ratio (0 at the top, 1 at the bottom). */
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

export function getReadingState(seriesSlug: string): SeriesReadingState {
  const value = storage.get<unknown>(stateKey(seriesSlug), null);
  if (!isRecord(value)) return { read: {}, scroll: {} };

  return {
    read: numberMap(value.read),
    scroll: numberMap(value.scroll),
  };
}

function saveState(seriesSlug: string, state: SeriesReadingState): void {
  storage.set(stateKey(seriesSlug), state);
}

export function isChapterRead(seriesSlug: string, chapterSlug: string): boolean {
  return chapterSlug in getReadingState(seriesSlug).read;
}

/** Marks a chapter as read and forgets its saved scroll position. */
export function markChapterRead(seriesSlug: string, chapterSlug: string): void {
  const state = getReadingState(seriesSlug);
  if (chapterSlug in state.read) return;

  state.read[chapterSlug] = Date.now();
  delete state.scroll[chapterSlug];
  saveState(seriesSlug, state);
}

export function markChapterUnread(seriesSlug: string, chapterSlug: string): void {
  const state = getReadingState(seriesSlug);
  if (!(chapterSlug in state.read)) return;

  delete state.read[chapterSlug];
  saveState(seriesSlug, state);
}

/** Flips a chapter and returns its new read state. */
export function toggleChapterRead(seriesSlug: string, chapterSlug: string): boolean {
  if (isChapterRead(seriesSlug, chapterSlug)) {
    markChapterUnread(seriesSlug, chapterSlug);
    return false;
  }

  markChapterRead(seriesSlug, chapterSlug);
  return true;
}

/** Silent scroll position for a chapter that is not read yet. */
export function saveScrollRatio(seriesSlug: string, chapterSlug: string, ratio: number): void {
  const state = getReadingState(seriesSlug);
  if (chapterSlug in state.read) return;

  state.scroll[chapterSlug] = clamp(ratio, 0, 1);
  saveState(seriesSlug, state);
}

/** Saved ratio for an unread chapter, or null when there is nothing to restore. */
export function getScrollRatio(seriesSlug: string, chapterSlug: string): number | null {
  const state = getReadingState(seriesSlug);
  if (chapterSlug in state.read) return null;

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
 * series order. With nothing read it opens the first chapter; when the last
 * chapter is read the series is up to date and that last chapter is opened.
 */
export function getContinueTarget(series: Series): ContinueTarget | null {
  const lastIndex = series.chapters.length - 1;
  if (lastIndex < 0) return null;

  const { read } = getReadingState(series.slug);
  let highest = -1;
  series.chapters.forEach((chapter, index) => {
    if (chapter.slug in read && index > highest) highest = index;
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
