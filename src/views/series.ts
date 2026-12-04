import { el } from "../dom";
import { chapterLabel, chapterCountLabel, pageCountLabel, statusLabel } from "../format";
import type { Series } from "../types";
import { seriesCover } from "./cover";
import { sitePage } from "./layout";

function chapterRow(series: Series, chapterSlug: string, index: number, pages: number): HTMLElement {
  return el(
    "li",
    {},
    el(
      "a",
      {
        class: "chapter-row",
        href: `#/s/${encodeURIComponent(series.slug)}/${encodeURIComponent(chapterSlug)}`,
      },
      el("span", { class: "chapter-index" }, String(index + 1).padStart(2, "0")),
      el("span", { class: "chapter-name" }, chapterLabel(chapterSlug)),
      el("span", { class: "chapter-count" }, pageCountLabel(pages)),
    ),
  );
}

export function renderSeries(series: Series): HTMLElement {
  document.title = `${series.title} — Panelio`;

  const list =
    series.chapters.length === 0
      ? el("p", { class: "muted" }, "Esta serie todavía no tiene capítulos.")
      : el(
          "ol",
          { class: "chapter-list" },
          ...series.chapters.map((chapter, index) =>
            chapterRow(series, chapter.slug, index, chapter.pages.length),
          ),
        );

  return sitePage(
    el("nav", { class: "crumbs", "aria-label": "Migas de pan" }, el("a", { href: "#/" }, "← Biblioteca")),
    el(
      "header",
      { class: "series-head" },
      seriesCover(series, "series-cover-lg"),
      el(
        "div",
        { class: "series-info" },
        el("p", { class: "eyebrow" }, "Serie"),
        el("h1", { class: "series-title-lg" }, series.title),
        el(
          "p",
          { class: "series-facts" },
          el("span", { class: "badge" }, statusLabel(series.status)),
          el("span", { class: "muted" }, chapterCountLabel(series.chapters.length)),
        ),
        series.description ? el("p", { class: "series-desc" }, series.description) : null,
      ),
    ),
    el("h2", { class: "section-title" }, "Capítulos"),
    list,
  );
}
