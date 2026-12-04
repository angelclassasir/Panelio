import { chapterLabel } from "../format";
import { chapterHref, seriesHref } from "../links";
import {
  getSeriesProgress,
  saveSeriesProgress,
  type SeriesProgress,
} from "../progress";
import { getSettings, updateSettings } from "../settings";
import type { Chapter, Series } from "../types";
import { clamp, throttle } from "../util";
import { createSettingsDialog, createShortcutsDialog } from "../views/dialogs";
import { chapterContent, chapterSection, createReaderView } from "../views/reader";

/** Line (px from the top) used to decide which page is being read. */
const REFERENCE_LINE = 140;
/** Loads the next chapter while the sentinel is still this far away. */
const PREFETCH_MARGIN = "1500px 0px 1500px 0px";
const SCROLL_STEP = 140;
/** Chapters this many viewports above the reader get emptied to a spacer. */
const COLLAPSE_AFTER = 3;
/** Chapters this close above the reader are rebuilt. */
const RESTORE_WITHIN = 2;

export interface ReaderSession {
  element: HTMLElement;
  start(): void;
  destroy(): void;
}

interface LoadedChapter {
  chapter: Chapter;
  section: HTMLElement;
  seriesIndex: number;
  showDivider: boolean;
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
  const loaded: LoadedChapter[] = [];
  const collapsed = new Set<HTMLElement>();

  const firstSection = chapterSection(series, initialChapter, initialIndex, false);
  view.pages.insertBefore(firstSection, view.sentinel);
  loaded.push({
    chapter: initialChapter,
    section: firstSection,
    seriesIndex: initialIndex,
    showDivider: false,
  });

  const settingsDialog = createSettingsDialog((patch) => updateSettings(patch));
  const helpDialog = createShortcutsDialog();
  view.element.append(settingsDialog, helpDialog);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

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

    const entry = loaded[position.sectionIndex];
    if (!entry) return;

    saveSeriesProgress(series.slug, {
      chapter: entry.chapter.slug,
      page: position.page,
      offset: position.offset,
    });
  }, 500);

  const prune = throttle(pruneSections, 400);

  function isLastChapterLoaded(): boolean {
    return initialIndex + loaded.length >= series.chapters.length;
  }

  function showEnd(): void {
    view.showLoadError(false);
    view.endNote.hidden = false;
    observer.disconnect();
  }

  function appendNextChapter(): void {
    if (destroyed || !armed) return;

    const seriesIndex = initialIndex + loaded.length;
    const next = series.chapters[seriesIndex];
    if (!next) {
      showEnd();
      return;
    }

    try {
      if (next.pages.length === 0) throw new Error("Capítulo sin páginas");

      const section = chapterSection(series, next, seriesIndex, true);
      view.pages.insertBefore(section, view.sentinel);
      loaded.push({ chapter: next, section, seriesIndex, showDivider: true });
      armed = false;
      view.showLoadError(false);

      if (isLastChapterLoaded()) showEnd();
      scheduleUpdate();
    } catch {
      view.showLoadError(true);
    }
  }

  function readPosition(): Position | null {
    if (loaded.length === 0) return null;

    let sectionIndex = 0;
    for (let index = 0; index < loaded.length; index += 1) {
      const entry = loaded[index];
      if (entry && entry.section.getBoundingClientRect().top <= REFERENCE_LINE) {
        sectionIndex = index;
      }
    }

    const entry = loaded[sectionIndex];
    if (!entry) return null;

    const frames = entry.section.querySelectorAll<HTMLElement>(".page-frame");
    let page = 0;
    let offset = 0;

    for (let index = 0; index < frames.length; index += 1) {
      const pageFrame = frames[index];
      if (!pageFrame) continue;

      const rect = pageFrame.getBoundingClientRect();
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
    let position = readPosition();
    if (!position) return;

    let entry = loaded[position.sectionIndex];
    if (entry && collapsed.has(entry.section)) {
      expand(entry);
      position = readPosition() ?? position;
      entry = loaded[position.sectionIndex];
    }
    if (!entry) return;

    if (position.sectionIndex !== currentSection) {
      currentSection = position.sectionIndex;
      view.setChapterLabel(chapterLabel(entry.chapter.slug));
      document.title = `${chapterLabel(entry.chapter.slug)} · ${series.title} — Panelio`;
      syncHash(entry.chapter);
      updateNav(entry.seriesIndex);
    }

    persist();
    prune();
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

  function collapse(entry: LoadedChapter): void {
    if (collapsed.has(entry.section)) return;

    const height = entry.section.offsetHeight;
    entry.section.style.height = `${height}px`;
    entry.section.replaceChildren();
    entry.section.dataset.collapsed = "true";
    entry.section.setAttribute("aria-hidden", "true");
    collapsed.add(entry.section);
  }

  function expand(entry: LoadedChapter): void {
    if (!collapsed.has(entry.section)) return;

    const before = entry.section.offsetHeight;
    entry.section.style.height = "";
    entry.section.removeAttribute("aria-hidden");
    entry.section.dataset.collapsed = "false";
    entry.section.replaceChildren(
      ...chapterContent(series, entry.chapter, entry.showDivider),
    );
    collapsed.delete(entry.section);

    const after = entry.section.offsetHeight;
    if (after !== before) {
      window.scrollTo(0, window.scrollY + after - before);
    }
  }

  function pruneSections(): void {
    if (destroyed || loaded.length < 2) return;

    const viewportTop = window.scrollY;
    const viewportHeight = window.innerHeight;

    const states = loaded.map((entry, index) => {
      const rect = entry.section.getBoundingClientRect();
      return {
        entry,
        index,
        bottom: rect.top + viewportTop + rect.height,
        isCollapsed: collapsed.has(entry.section),
      };
    });

    for (const state of states) {
      if (state.isCollapsed) {
        if (
          state.index === currentSection ||
          state.bottom > viewportTop - viewportHeight * RESTORE_WITHIN
        ) {
          expand(state.entry);
        }
        continue;
      }

      if (state.index === currentSection) continue;

      if (state.bottom < viewportTop - viewportHeight * COLLAPSE_AFTER) {
        collapse(state.entry);
      }
    }
  }

  function goToChapter(offset: number): void {
    const target = series.chapters[initialIndex + currentSection + offset];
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
        window.scrollBy({
          top: event.shiftKey ? -pageStep : pageStep,
          behavior: reducedMotion.matches ? "auto" : "smooth",
        });
        break;
      case "n":
      case "N":
        goToChapter(1);
        break;
      case "p":
      case "P":
        goToChapter(-1);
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

  function onPagesClick(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest("a, button")) return;
    if (!getSettings().tapToHideBar) return;
    view.toggleBar();
  }

  function onPageHide(): void {
    persist.flush();
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === "hidden") persist.flush();
  }

  function restore(progress: SeriesProgress): void {
    const entry = loaded[0];
    if (!entry) return;

    const frames = entry.section.querySelectorAll<HTMLElement>(".page-frame");
    if (frames.length === 0) return;

    const pageFrame = frames[clamp(progress.page, 0, frames.length - 1)];
    if (!pageFrame) return;

    const rect = pageFrame.getBoundingClientRect();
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
    view.loadErrorRetry.addEventListener("click", () => {
      armed = true;
      appendNextChapter();
    });
    view.pages.addEventListener("click", onPagesClick);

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
    view.pages.removeEventListener("click", onPagesClick);

    if (frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    persist.cancel();
    prune.cancel();

    if (settingsDialog.open) settingsDialog.close();
    if (helpDialog.open) helpDialog.close();
  }

  view.setChapterLabel(chapterLabel(initialChapter.slug));
  updateNav(initialIndex);
  if (isLastChapterLoaded()) showEnd();

  return { element: view.element, start, destroy };
}
