import { el } from "../dom";
import { chapterLabel, chapterCountLabel, pageCountLabel, statusLabel } from "../format";
import { chapterHref } from "../links";
import { getSeriesProgress, requestResume } from "../progress";
import type { Chapter, Series } from "../types";
import { seriesCover } from "./cover";
import { sitePage } from "./layout";

type ChapterState = "read" | "current";

function chapterRow(
  series: Series,
  chapter: Chapter,
  index: number,
  state: ChapterState | null,
): HTMLElement {
  return el(
    "li",
    {},
    el(
      "a",
      {
        class: `chapter-row${state ? ` is-${state}` : ""}`,
        href: chapterHref(series.slug, chapter.slug),
      },
      el("span", { class: "chapter-index" }, String(index + 1).padStart(2, "0")),
      el(
        "span",
        { class: "chapter-name" },
        chapterLabel(chapter.slug),
        state
          ? el(
              "span",
              { class: `chapter-state is-${state}` },
              state === "read" ? "Leído" : "En curso",
            )
          : null,
      ),
      el("span", { class: "chapter-count" }, pageCountLabel(chapter.pages.length)),
    ),
  );
}

function continueCard(series: Series, chapter: Chapter, page: number): HTMLElement {
  return el(
    "a",
    {
      class: "continue",
      href: chapterHref(series.slug, chapter.slug),
      onClick: () => requestResume(series.slug),
    },
    el(
      "span",
      { class: "continue-text" },
      el("span", { class: "continue-label" }, "Continuar"),
      el(
        "span",
        { class: "continue-chapter" },
        `${chapterLabel(chapter.slug)} · página ${page + 1}`,
      ),
    ),
    el("span", { class: "continue-arrow", "aria-hidden": "true" }, "→"),
  );
}

export function renderSeries(series: Series): HTMLElement {
  document.title = `${series.title} — Panelio`;

  const progress = getSeriesProgress(series.slug);
  const progressIndex = progress
    ? series.chapters.findIndex((chapter) => chapter.slug === progress.chapter)
    : -1;
  const resumeChapter = progressIndex >= 0 ? series.chapters[progressIndex] : undefined;

  const list =
    series.chapters.length === 0
      ? el("p", { class: "muted" }, "Esta serie todavía no tiene capítulos.")
      : el(
          "ol",
          { class: "chapter-list" },
          ...series.chapters.map((chapter, index) => {
            const state: ChapterState | null =
              progressIndex < 0
                ? null
                : index < progressIndex
                  ? "read"
                  : index === progressIndex
                    ? "current"
                    : null;
            return chapterRow(series, chapter, index, state);
          }),
        );

  return sitePage(
    el(
      "nav",
      { class: "crumbs", "aria-label": "Migas de pan" },
      el("a", { href: "#/" }, "← Biblioteca"),
    ),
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
    progress && resumeChapter
      ? continueCard(
          series,
          resumeChapter,
          Math.min(progress.page, Math.max(0, resumeChapter.pages.length - 1)),
        )
      : null,
    el("h2", { class: "section-title" }, "Capítulos"),
    list,
  );
}
