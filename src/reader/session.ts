import { chapterHref, seriesHref } from "../links";
import {
  getChapterState,
  getScrollRatio,
  markChapterOpened,
  markChapterRead,
  saveScrollRatio,
} from "../progress";
import { getSettings, updateSettings } from "../settings";
import type { Chapter, Series } from "../types";
import { clamp, throttle } from "../util";
import { createSettingsDialog, createShortcutsDialog } from "../views/dialogs";
import { createReaderView } from "../views/reader";

const SCROLL_STEP = 140;

export interface ReaderSession {
  element: HTMLElement;
  start(): void;
  destroy(): void;
}

export function createReaderSession(series: Series, chapter: Chapter, index: number): ReaderSession {
  const view = createReaderView(series, chapter, index);
  const settingsDialog = createSettingsDialog((patch) => updateSettings(patch));
  const helpDialog = createShortcutsDialog();
  view.element.append(settingsDialog, helpDialog);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let destroyed = false;
  let started = false;
  let read = getChapterState(series.slug, chapter.slug) === "read";

  if (!read) markChapterOpened(series.slug, chapter.slug);

  const persistScroll = throttle(() => {
    if (read) return;
    saveScrollRatio(series.slug, chapter.slug, currentRatio());
  }, 400);

  function maxScroll(): number {
    return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function currentRatio(): number {
    const max = maxScroll();
    return max <= 0 ? 0 : clamp(window.scrollY / max, 0, 1);
  }

  function markRead(): void {
    if (read) return;

    read = true;
    persistScroll.cancel();
    markChapterRead(series.slug, chapter.slug);
  }

  // Reaching the second-to-last or last page is enough to mark the chapter read.
  const watchedPages = [...view.pages.querySelectorAll<HTMLElement>(".page-frame")].slice(-2);
  const observer =
    !read && watchedPages.length > 0
      ? new IntersectionObserver(
          (entries) => {
            if (entries.some((entry) => entry.isIntersecting)) markRead();
          },
          { threshold: 0 },
        )
      : null;

  if (observer) {
    for (const page of watchedPages) observer.observe(page);
  }

  function goNext(): void {
    const next = series.chapters[index + 1];
    if (next) window.location.hash = chapterHref(series.slug, next.slug);
  }

  function goPrevious(): void {
    const previous = series.chapters[index - 1];
    if (previous) window.location.hash = chapterHref(series.slug, previous.slug);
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
      case "ArrowRight":
        if (event.shiftKey) return;
        event.preventDefault();
        goNext();
        break;
      case "ArrowLeft":
        if (event.shiftKey) return;
        event.preventDefault();
        goPrevious();
        break;
      case "n":
      case "N":
        goNext();
        break;
      case "p":
      case "P":
        goPrevious();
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

  function onScroll(): void {
    if (destroyed) return;
    persistScroll();
  }

  function onPageHide(): void {
    persistScroll.flush();
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === "hidden") persistScroll.flush();
  }

  function restoreScroll(): void {
    if (read) return;

    const ratio = getScrollRatio(series.slug, chapter.slug);
    if (ratio === null) return;

    const max = maxScroll();
    if (max <= 0) return;

    window.scrollTo(0, Math.round(max * ratio));
  }

  function openDialog(dialog: HTMLDialogElement): void {
    if (!dialog.open) dialog.showModal();
  }

  function start(): void {
    if (started) return;
    started = true;

    view.settingsButton.addEventListener("click", () => openDialog(settingsDialog));
    view.helpButton.addEventListener("click", () => openDialog(helpDialog));
    view.pages.addEventListener("click", onPagesClick);

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pagehide", onPageHide);
    document.addEventListener("visibilitychange", onVisibilityChange);

    restoreScroll();
  }

  function destroy(): void {
    if (destroyed) return;

    persistScroll.flush();
    destroyed = true;

    observer?.disconnect();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("pagehide", onPageHide);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    view.pages.removeEventListener("click", onPagesClick);

    persistScroll.cancel();

    if (settingsDialog.open) settingsDialog.close();
    if (helpDialog.open) helpDialog.close();
  }

  return { element: view.element, start, destroy };
}
