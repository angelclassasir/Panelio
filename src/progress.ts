import { storage } from "./storage";
import { clamp, isRecord } from "./util";

export interface SeriesProgress {
  chapter: string;
  /** 0-based page index inside the chapter. */
  page: number;
  /** 0..1 offset inside that page. */
  offset: number;
  updatedAt: number;
}

const progressKey = (seriesSlug: string): string => `progress:${seriesSlug}`;

export function getSeriesProgress(seriesSlug: string): SeriesProgress | null {
  const value = storage.get<unknown>(progressKey(seriesSlug), null);
  if (!isRecord(value)) return null;

  const { chapter, page, offset, updatedAt } = value;
  if (typeof chapter !== "string" || chapter.length === 0) return null;
  if (typeof page !== "number" || !Number.isInteger(page) || page < 0) return null;
  if (typeof offset !== "number" || !Number.isFinite(offset)) return null;

  return {
    chapter,
    page,
    offset: clamp(offset, 0, 1),
    updatedAt: typeof updatedAt === "number" ? updatedAt : 0,
  };
}

export function saveSeriesProgress(
  seriesSlug: string,
  progress: Pick<SeriesProgress, "chapter" | "page" | "offset">,
): void {
  storage.set(progressKey(seriesSlug), { ...progress, updatedAt: Date.now() });
}

let resumeRequest: string | null = null;

/** Marks the next reader opened for this series to restore the saved position. */
export function requestResume(seriesSlug: string): void {
  resumeRequest = seriesSlug;
}

export function consumeResume(seriesSlug: string): boolean {
  if (resumeRequest !== seriesSlug) return false;
  resumeRequest = null;
  return true;
}
