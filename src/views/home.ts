import { el } from "../dom";
import { chapterCountLabel, seriesCountLabel, statusLabel } from "../format";
import { chapterHref, seriesHref } from "../links";
import { getContinueTarget } from "../progress";
import type { Manifest, Series } from "../types";
import { seriesCover } from "./cover";
import { sitePage } from "./layout";

function seriesCard(series: Series): HTMLElement {
  const target = getContinueTarget(series);

  return el(
    "li",
    { class: "series-card" },
    el(
      "a",
      { class: "series-link", href: seriesHref(series.slug) },
      seriesCover(series, "series-cover"),
      el(
        "div",
        { class: "series-body" },
        el("h2", { class: "series-title" }, series.title),
        el(
          "p",
          { class: "series-meta" },
          `${chapterCountLabel(series.chapters.length)} · ${statusLabel(series.status)}`,
        ),
      ),
    ),
    target
      ? el(
          "a",
          {
            class: "series-continue",
            href: chapterHref(series.slug, target.chapter.slug),
          },
          el("span", {}, target.upToDate ? "Al día" : "Continuar"),
          el("span", { class: "series-continue-arrow", "aria-hidden": "true" }, "→"),
        )
      : null,
  );
}

export function renderHome(manifest: Manifest): HTMLElement {
  document.title = "Panelio";

  if (manifest.series.length === 0) {
    return sitePage(
      el(
        "section",
        { class: "state" },
        el("p", { class: "eyebrow" }, "Biblioteca"),
        el("h1", {}, "Aún no hay series"),
        el(
          "p",
          {},
          "Añade páginas a public/content/ y ejecuta npm run build para que aparezcan aquí.",
        ),
      ),
    );
  }

  const chapters = manifest.series.reduce((total, series) => total + series.chapters.length, 0);

  return sitePage(
    el(
      "section",
      { class: "home-head" },
      el("p", { class: "eyebrow" }, "Biblioteca"),
      el("h1", { class: "display" }, "Tus series"),
      el("p", { class: "lede" }, `${seriesCountLabel(manifest.series.length)} · ${chapterCountLabel(chapters)}`),
    ),
    el("ul", { class: "series-grid" }, ...manifest.series.map(seriesCard)),
  );
}
