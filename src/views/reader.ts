import { el } from "../dom";
import { chapterLabel } from "../format";
import { chapterHref, seriesHref } from "../links";
import type { Chapter, Series } from "../types";
import { createPageFrame } from "./pages";

export interface ReaderView {
  element: HTMLElement;
  bar: HTMLElement;
  pages: HTMLElement;
  lastPage: HTMLElement | null;
  settingsButton: HTMLButtonElement;
  helpButton: HTMLButtonElement;
  toggleBar(): boolean;
}

export const LAST_CHAPTER_LABEL = "Último capítulo disponible";
export const FIRST_CHAPTER_LABEL = "No hay capítulo anterior";

/** Inner content of a chapter: page frames only, no dividers. */
export function chapterSection(series: Series, chapter: Chapter, seriesIndex: number): HTMLElement {
  const section = el("section", {
    class: "reader-chapter-section",
    "data-chapter": chapter.slug,
    "data-index": seriesIndex,
  });

  chapter.pages.forEach((page, index) => {
    section.append(createPageFrame(page, chapter, series, index));
  });

  return section;
}

function topBarTools(series: Series, index: number): HTMLElement[] {
  const previous = series.chapters[index - 1];
  const next = series.chapters[index + 1];

  const previousControl = previous
    ? el(
        "a",
        {
          class: "reader-tool",
          href: chapterHref(series.slug, previous.slug),
          "aria-label": "Capítulo anterior",
          title: "Capítulo anterior",
        },
        "‹",
      )
    : el(
        "span",
        {
          class: "reader-tool is-disabled",
          "aria-disabled": "true",
          "aria-label": FIRST_CHAPTER_LABEL,
          title: FIRST_CHAPTER_LABEL,
        },
        "‹",
      );

  const nextControl = next
    ? el(
        "a",
        {
          class: "reader-tool",
          href: chapterHref(series.slug, next.slug),
          "aria-label": "Capítulo siguiente",
          title: "Capítulo siguiente",
        },
        "›",
      )
    : el(
        "span",
        {
          class: "reader-tool is-disabled",
          "aria-disabled": "true",
          "aria-label": LAST_CHAPTER_LABEL,
          title: LAST_CHAPTER_LABEL,
        },
        "›",
      );

  return [previousControl, nextControl];
}

function endBar(series: Series, index: number): HTMLElement {
  const previous = series.chapters[index - 1];
  const next = series.chapters[index + 1];

  const previousLink = previous
    ? el(
        "a",
        { class: "nav-link", href: chapterHref(series.slug, previous.slug) },
        "← Anterior",
      )
    : el(
        "span",
        { class: "nav-link is-disabled", "aria-disabled": "true" },
        "← Anterior",
      );

  const nextLink = next
    ? el(
        "a",
        { class: "nav-link", href: chapterHref(series.slug, next.slug) },
        "Siguiente →",
      )
    : el(
        "span",
        { class: "nav-link is-disabled nav-last", "aria-disabled": "true" },
        LAST_CHAPTER_LABEL,
      );

  return el(
    "nav",
    { class: "reader-nav", "aria-label": "Navegación entre capítulos" },
    previousLink,
    el("a", { class: "nav-link is-center", href: seriesHref(series.slug) }, "Volver a la serie"),
    nextLink,
  );
}

export function createReaderView(series: Series, chapter: Chapter, index: number): ReaderView {
  document.title = `${chapterLabel(chapter.slug)} · ${series.title} — Panelio`;

  const chapterLabelEl = el("span", { class: "reader-chapter" }, chapterLabel(chapter.slug));

  const section = chapterSection(series, chapter, index);
  const pages = el("div", { class: "reader-pages" }, section);
  const frames = section.querySelectorAll<HTMLElement>(".page-frame");
  const lastPage = frames.length > 0 ? (frames[frames.length - 1] ?? null) : null;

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

  const bar = el(
    "header",
    { class: "reader-bar" },
    el(
      "a",
      {
        class: "reader-back",
        href: seriesHref(series.slug),
        "aria-label": "Volver a la serie",
      },
      el("span", { class: "reader-back-arrow", "aria-hidden": "true" }, "←"),
      el("span", { class: "reader-series" }, series.title),
    ),
    chapterLabelEl,
    el("div", { class: "reader-tools" }, ...topBarTools(series, index), helpButton, settingsButton),
  );

  const element = el(
    "div",
    { class: "reader" },
    bar,
    el("main", { class: "reader-main" }, pages, endBar(series, index)),
  );

  let barHidden = false;

  return {
    element,
    bar,
    pages,
    lastPage,
    settingsButton,
    helpButton,
    toggleBar(): boolean {
      barHidden = !barHidden;
      element.classList.toggle("is-bar-hidden", barHidden);
      bar.toggleAttribute("inert", barHidden);
      bar.setAttribute("aria-hidden", String(barHidden));
      return barHidden;
    },
  };
}
