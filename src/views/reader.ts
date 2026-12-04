import { el } from "../dom";
import { chapterLabel } from "../format";
import { seriesHref } from "../links";
import type { Chapter, Series } from "../types";
import { createPageFrame } from "./pages";

export interface ReaderView {
  element: HTMLElement;
  bar: HTMLElement;
  pages: HTMLElement;
  sentinel: HTMLElement;
  endNote: HTMLElement;
  settingsButton: HTMLButtonElement;
  helpButton: HTMLButtonElement;
  loadErrorRetry: HTMLButtonElement;
  setChapterLabel(label: string): void;
  setNav(prevHref: string | null, nextHref: string | null): void;
  showLoadError(visible: boolean): void;
  toggleBar(): boolean;
}

function applyNavLink(link: HTMLAnchorElement, href: string | null): void {
  if (href) {
    link.href = href;
    link.classList.remove("is-disabled");
    link.removeAttribute("aria-hidden");
    link.removeAttribute("tabindex");
    return;
  }

  link.removeAttribute("href");
  link.classList.add("is-disabled");
  link.setAttribute("aria-hidden", "true");
  link.setAttribute("tabindex", "-1");
}

/** Inner content of a chapter: optional divider, then page frames. */
export function chapterContent(
  series: Series,
  chapter: Chapter,
  showDivider: boolean,
): HTMLElement[] {
  const nodes: HTMLElement[] = [];

  if (showDivider) {
    nodes.push(
      el("div", { class: "chapter-divider" }, el("span", {}, chapterLabel(chapter.slug))),
    );
  }

  chapter.pages.forEach((page, index) => {
    nodes.push(createPageFrame(page, chapter, series, index));
  });

  return nodes;
}

export function chapterSection(
  series: Series,
  chapter: Chapter,
  seriesIndex: number,
  showDivider: boolean,
): HTMLElement {
  const section = el("section", {
    class: "reader-chapter-section",
    "data-chapter": chapter.slug,
    "data-index": seriesIndex,
  });

  section.append(...chapterContent(series, chapter, showDivider));
  return section;
}

export function createReaderView(series: Series, chapter: Chapter): ReaderView {
  document.title = `${chapterLabel(chapter.slug)} · ${series.title} — Panelio`;

  const chapterLabelEl = el("span", { class: "reader-chapter" }, chapterLabel(chapter.slug));
  const liveRegion = el("div", {
    class: "sr-only",
    "aria-live": "polite",
    "aria-atomic": "true",
  });
  liveRegion.textContent = chapterLabel(chapter.slug);

  const pages = el("div", { class: "reader-pages" });
  const sentinel = el("div", { class: "reader-sentinel", "aria-hidden": "true" });

  const loadErrorRetry = el("button", { class: "button", type: "button" }, "Reintentar");
  const loadError = el(
    "div",
    { class: "reader-load-error", role: "alert", hidden: true },
    el("p", {}, "No se pudo cargar el capítulo siguiente."),
    loadErrorRetry,
  );

  const endNote = el(
    "div",
    { class: "reader-end", hidden: true },
    el("p", { class: "reader-end-title" }, "Has llegado al último capítulo"),
    el("a", { class: "button", href: seriesHref(series.slug) }, "Volver a la serie"),
  );

  pages.append(sentinel, loadError, endNote);

  const settingsButton = el(
    "button",
    {
      class: "reader-tool",
      type: "button",
      "aria-label": "Ajustes de lectura",
      title: "Ajustes de lectura (Aa)",
    },
    "Aa",
  );
  const helpButton = el(
    "button",
    {
      class: "reader-tool",
      type: "button",
      "aria-label": "Atajos de teclado",
      title: "Atajos de teclado (?)",
    },
    "?",
  );

  const prevLink = el("a", { class: "nav-link" }, "← Capítulo anterior");
  const centerLink = el("a", { class: "nav-link is-center", href: seriesHref(series.slug) }, "Serie");
  const nextLink = el("a", { class: "nav-link" }, "Capítulo siguiente →");

  const bar = el(
    "header",
    { class: "reader-bar" },
    el(
      "a",
      {
        class: "reader-back",
        href: seriesHref(series.slug),
        "aria-label": `Volver a ${series.title}`,
      },
      el("span", { class: "reader-back-arrow", "aria-hidden": "true" }, "←"),
      el("span", { class: "reader-series" }, series.title),
    ),
    chapterLabelEl,
    el("div", { class: "reader-tools" }, helpButton, settingsButton),
  );

  const element = el(
    "div",
    { class: "reader" },
    bar,
    el(
      "main",
      { class: "reader-main" },
      pages,
      el(
        "nav",
        { class: "reader-nav", "aria-label": "Navegación entre capítulos" },
        prevLink,
        centerLink,
        nextLink,
      ),
      liveRegion,
    ),
  );

  const setNav = (prevHref: string | null, nextHref: string | null): void => {
    applyNavLink(prevLink, prevHref);
    applyNavLink(nextLink, nextHref);
  };

  setNav(null, null);

  let barHidden = false;

  return {
    element,
    bar,
    pages,
    sentinel,
    endNote,
    settingsButton,
    helpButton,
    loadErrorRetry,
    setChapterLabel(label: string): void {
      chapterLabelEl.textContent = label;
      liveRegion.textContent = label;
    },
    setNav,
    showLoadError(visible: boolean): void {
      loadError.hidden = !visible;
    },
    toggleBar(): boolean {
      barHidden = !barHidden;
      element.classList.toggle("is-bar-hidden", barHidden);
      bar.toggleAttribute("inert", barHidden);
      bar.setAttribute("aria-hidden", String(barHidden));
      return barHidden;
    },
  };
}
