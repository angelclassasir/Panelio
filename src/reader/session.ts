import { chapterLabel } from "../format";
import { chapterHref, seriesHref } from "../links";
import {
  getSeriesProgress,
  saveSeriesProgress,
  type SeriesProgress,
} from "../progress";
import { updateSettings } from "../settings";
import type { Chapter, Series } from "../types";
import { clamp, throttle } from "../util";
import { createSettingsDialog, createShortcutsDialog } from "../views/dialogs";
import { chapterSection, createReaderView } from "../views/reader";

/** Line (px from the top) used to decide which page is being read. */
const REFERENCE_LINE = 140;
/** Loads the next chapter while the sentinel is still this far away. */
const PREFETCH_MARGIN = "1500px 0px 1500px 0px";
const SCROLL_STEP = 140;

export interface ReaderSession {
  element: HTMLElement;
  start(): void;
  destroy(): void;
}

interface Position {
  sectionIndex: number;
  page: number;
  offset: number;
}

export function createReaderSession(
  series: Series,
  initialChapter: Chapter,
  initialIndex: number,
  options: { resume: boolean },
): ReaderSession {
  const view = createReaderView(series, initialChapter);
  const loaded: Chapter[] = [initialChapter];
  const sections: HTMLElement[] = [];

  const firstSection = chapterSection(initialChapter, false);
  view.pages.insertBefore(firstSection, view.sentinel);
  sections.push(firstSection);

  const settingsDialog = createSettingsDialog((patch) => updateSettings(patch));
  const helpDialog = createShortcutsDialog();
  view.element.append(settingsDialog, helpDialog);

  let currentSection = 0;
  let armed = true;
  let destroyed = false;
  let started = false;
  let frame = 0;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) appendNextChapter();
      }
    },
    { rootMargin: PREFETCH_MARGIN, threshold: 0 },
  );

  const persist = throttle(() => {
    const position = readPosition();
    if (!position) return;

    const chapter = loaded[position.sectionIndex];
    if (!chapter) return;

    saveSeriesProgress(series.slug, {
      chapter: chapter.slug,
      page: position.page,
      offset: position.offset,
    });
  }, 500);

  function isLastChapterLoaded(): boolean {
    return initialIndex + loaded.length >= series.chapters.length;
  }

  function showEnd(): void {
    view.endNote.hidden = false;
    observer.disconnect();
  }

  function appendNextChapter(): void {
    if (destroyed || !armed) return;

    const next = series.chapters[initialIndex + loaded.length];
    if (!next) {
      showEnd();
      return;
    }

    const section = chapterSection(next, true);
    view.pages.insertBefore(section, view.sentinel);
    loaded.push(next);
    sections.push(section);
    armed = false;

    if (isLastChapterLoaded()) showEnd();
    scheduleUpdate();
  }

  function readPosition(): Position | null {
    if (sections.length === 0) return null;

    let sectionIndex = 0;
    for (let index = 0; index < sections.length; index += 1) {
      const section = sections[index];
      if (section && section.getBoundingClientRect().top <= REFERENCE_LINE) {
        sectionIndex = index;
      }
    }

    const section = sections[sectionIndex];
    if (!section) return null;

    const images = section.querySelectorAll<HTMLImageElement>("img.reader-page");
    let page = 0;
    let offset = 0;

    for (let index = 0; index < images.length; index += 1) {
      const image = images[index];
      if (!image) continue;

      const rect = image.getBoundingClientRect();
      if (rect.top <= REFERENCE_LINE) {
        page = index;
        offset = rect.height > 0 ? clamp((REFERENCE_LINE - rect.top) / rect.height, 0, 1) : 0;
      }
    }

    return { sectionIndex, page, offset };
  }

  function syncHash(chapter: Chapter): void {
    const hash = chapterHref(series.slug, chapter.slug);
    if (window.location.hash !== hash) {
      window.history.replaceState(window.history.state, "", hash);
    }
  }

  function updateNav(seriesIndex: number): void {
    const previous = series.chapters[seriesIndex - 1];
    const next = series.chapters[seriesIndex + 1];
    view.setNav(
      previous ? chapterHref(series.slug, previous.slug) : null,
      next ? chapterHref(series.slug, next.slug) : null,
    );
  }

  function update(): void {
    const position = readPosition();
    if (!position) return;

    const chapter = loaded[position.sectionIndex];
    if (!chapter) return;

    if (position.sectionIndex !== currentSection) {
      currentSection = position.sectionIndex;
      view.setChapterLabel(chapterLabel(chapter.slug));
      document.title = `${chapterLabel(chapter.slug)} · ${series.title} — Panelio`;
      syncHash(chapter);
      updateNav(initialIndex + position.sectionIndex);
    }

    persist();
  }

  function scheduleUpdate(): void {
    if (frame !== 0) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  }

  function onScroll(): void {
    if (destroyed) return;

    if (!armed) {
      armed = true;
      if (isSentinelNear()) appendNextChapter();
    }

    scheduleUpdate();
  }

  function isSentinelNear(): boolean {
    const rect = view.sentinel.getBoundingClientRect();
    return rect.top <= window.innerHeight + 1500;
  }

  function goToChapter(sectionOffset: number): void {
    const target = series.chapters[initialIndex + sectionOffset];
    if (target) window.location.hash = chapterHref(series.slug, target.slug);
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (document.querySelector("dialog[open]")) return;

    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.isContentEditable) return;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT") {
        return;
      }
      if (event.key === " " && target.closest("button, a")) return;
    }

    const pageStep = Math.max(320, Math.round(window.innerHeight * 0.9));

    switch (event.key) {
      case "j":
      case "J":
      case "ArrowDown":
        event.preventDefault();
        window.scrollBy(0, SCROLL_STEP);
        break;
      case "k":
      case "K":
      case "ArrowUp":
        event.preventDefault();
        window.scrollBy(0, -SCROLL_STEP);
        break;
      case " ":
      case "Spacebar":
        event.preventDefault();
        window.scrollBy({ top: event.shiftKey ? -pageStep : pageStep, behavior: "smooth" });
        break;
      case "n":
      case "N":
        goToChapter(currentSection + 1);
        break;
      case "p":
      case "P":
        goToChapter(currentSection - 1);
        break;
      case "Escape":
        window.location.hash = seriesHref(series.slug);
        break;
      case "?":
        event.preventDefault();
        openDialog(helpDialog);
        break;
    }
  }

  function onPageHide(): void {
    persist.flush();
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === "hidden") persist.flush();
  }

  function restore(progress: SeriesProgress): void {
    const section = sections[0];
    if (!section) return;

    const images = section.querySelectorAll<HTMLImageElement>("img.reader-page");
    if (images.length === 0) return;

    const image = images[clamp(progress.page, 0, images.length - 1)];
    if (!image) return;

    const rect = image.getBoundingClientRect();
    const barHeight = view.bar.getBoundingClientRect().height;
    const top = window.scrollY + rect.top + rect.height * progress.offset - barHeight - 8;
    window.scrollTo(0, Math.max(0, top));
  }

  function openDialog(dialog: HTMLDialogElement): void {
    if (!dialog.open) dialog.showModal();
  }

  function start(): void {
    if (started) return;
    started = true;

    const progress = getSeriesProgress(series.slug);
    if (options.resume && progress && progress.chapter === initialChapter.slug) {
      restore(progress);
    }

    view.settingsButton.addEventListener("click", () => openDialog(settingsDialog));
    view.helpButton.addEventListener("click", () => openDialog(helpDialog));

    if (!isLastChapterLoaded()) observer.observe(view.sentinel);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", scheduleUpdate);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);

    update();
  }

  function destroy(): void {
    if (destroyed) return;

    persist.flush();
    destroyed = true;

    observer.disconnect();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", scheduleUpdate);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibilityChange);

    if (frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    persist.cancel();

    if (settingsDialog.open) settingsDialog.close();
    if (helpDialog.open) helpDialog.close();
  }

  view.setChapterLabel(chapterLabel(initialChapter.slug));
  updateNav(initialIndex);
  if (isLastChapterLoaded()) showEnd();

  return { element: view.element, start, destroy };
}
