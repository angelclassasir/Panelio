import { el } from "../dom";
import { chapterLabel } from "../format";
import type { Chapter, Series } from "../types";

function chapterHref(series: Series, chapter: Chapter): string {
  return `#/s/${encodeURIComponent(series.slug)}/${encodeURIComponent(chapter.slug)}`;
}

function navLink(
  href: string | null,
  label: string,
  extraClass = "",
): HTMLElement {
  const className = `nav-link${extraClass ? ` ${extraClass}` : ""}`;
  if (!href) {
    return el("span", { class: `${className} is-disabled`, "aria-hidden": "true" }, label);
  }
  return el("a", { class: className, href }, label);
}

export function renderReader(
  series: Series,
  chapter: Chapter,
  previous?: Chapter,
  next?: Chapter,
): HTMLElement {
  document.title = `${chapterLabel(chapter.slug)} · ${series.title} — Panelio`;

  const pages = chapter.pages.map((page, index) =>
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

  return el(
    "div",
    { class: "reader" },
    el(
      "header",
      { class: "reader-bar" },
      el(
        "a",
        { class: "reader-back", href: `#/s/${encodeURIComponent(series.slug)}` },
        el("span", { class: "reader-back-arrow", "aria-hidden": "true" }, "←"),
        el("span", { class: "reader-series" }, series.title),
      ),
      el("span", { class: "reader-chapter" }, chapterLabel(chapter.slug)),
    ),
    el(
      "main",
      { class: "reader-main" },
      el("div", { class: "reader-pages" }, ...pages),
      el(
        "nav",
        { class: "reader-nav", "aria-label": "Navegación entre capítulos" },
        navLink(previous ? chapterHref(series, previous) : null, "← Capítulo anterior"),
        navLink(`#/s/${encodeURIComponent(series.slug)}`, "Serie", "is-center"),
        navLink(next ? chapterHref(series, next) : null, "Capítulo siguiente →"),
      ),
    ),
  );
}
