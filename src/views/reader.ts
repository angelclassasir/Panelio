import { el } from "../dom";
import { chapterLabel } from "../format";
import { seriesHref } from "../links";
import type { Chapter, Series } from "../types";

export interface ReaderView {
  element: HTMLElement;
  bar: HTMLElement;
  pages: HTMLElement;
  sentinel: HTMLElement;
  endNote: HTMLElement;
  settingsButton: HTMLButtonElement;
  helpButton: HTMLButtonElement;
  setChapterLabel(label: string): void;
  setNav(prevHref: string | null, nextHref: string | null): void;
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

/** Builds one chapter block: optional divider, then its pages. */
export function chapterSection(chapter: Chapter, showDivider: boolean): HTMLElement {
  const section = el("section", {
    class: "reader-chapter-section",
    "data-chapter": chapter.slug,
  });

  if (showDivider) {
    section.append(el("div", { class: "chapter-divider" }, el("span", {}, chapterLabel(chapter.slug))));
  }

  chapter.pages.forEach((page, index) => {
    section.append(
      el("img", {
        class: "reader-page",
        src: page.path,
        alt: `Página ${index + 1} de ${chapter.pages.length}`,
        width: page.width,
        height: page.height,
        loading: "lazy",
        decoding: "async",
      }),
    );
  });

  return section;
}

export function createReaderView(series: Series, chapter: Chapter): ReaderView {
  document.title = `${chapterLabel(chapter.slug)} · ${series.title} — Panelio`;

  const chapterLabelEl = el("span", { class: "reader-chapter" }, chapterLabel(chapter.slug));
  const pages = el("div", { class: "reader-pages" });
  const sentinel = el("div", { class: "reader-sentinel", "aria-hidden": "true" });
  const endNote = el(
    "div",
    { class: "reader-end", hidden: true },
    el("p", { class: "reader-end-title" }, "Has llegado al último capítulo"),
    el("a", { class: "button", href: seriesHref(series.slug) }, "Volver a la serie"),
  );

  pages.append(sentinel, endNote);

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
      { class: "reader-back", href: seriesHref(series.slug) },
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
    ),
  );

  const setNav = (prevHref: string | null, nextHref: string | null): void => {
    applyNavLink(prevLink, prevHref);
    applyNavLink(nextLink, nextHref);
  };

  setNav(null, null);

  return {
    element,
    bar,
    pages,
    sentinel,
    endNote,
    settingsButton,
    helpButton,
    setChapterLabel(label: string): void {
      chapterLabelEl.textContent = label;
    },
    setNav,
  };
}
