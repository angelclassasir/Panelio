import { el } from "../dom";
import { chapterLabel, chapterCountLabel, pageCountLabel, statusLabel } from "../format";
import { chapterHref } from "../links";
import {
  getChapterState,
  getContinueTarget,
  toggleChapterRead,
  type ChapterStateOrUnseen,
} from "../progress";
import type { Chapter, Series } from "../types";
import { seriesCover } from "./cover";
import { sitePage } from "./layout";

const STATE_LABELS: Record<ChapterStateOrUnseen, string> = {
  unseen: "Sin abrir",
  opened: "En curso",
  read: "Leído",
};

const STATE_ICONS: Record<ChapterStateOrUnseen, string> = {
  unseen: "○",
  opened: "◐",
  read: "✓",
};

interface ContinueCard {
  element: HTMLElement;
  refresh(): void;
}

function continueCard(series: Series): ContinueCard | null {
  const target = getContinueTarget(series);
  if (!target) return null;

  const label = el("span", { class: "continue-label" });
  const chapterName = el("span", { class: "continue-chapter" });
  const link = el(
    "a",
    { class: "continue" },
    el("span", { class: "continue-text" }, label, chapterName),
    el("span", { class: "continue-arrow", "aria-hidden": "true" }, "→"),
  );

  const refresh = (): void => {
    const current = getContinueTarget(series);
    if (!current) return;

    link.href = chapterHref(series.slug, current.chapter.slug);
    label.textContent = current.upToDate ? "Al día" : "Continuar";
    chapterName.textContent = chapterLabel(current.chapter.slug);
  };

  refresh();
  return { element: link, refresh };
}

function chapterRow(
  series: Series,
  chapter: Chapter,
  index: number,
  onChange: () => void,
): HTMLElement {
  const icon = el("span", { class: "chapter-icon", "aria-hidden": "true" });
  const screenReaderState = el("span", { class: "sr-only" });
  const name = el(
    "span",
    { class: "chapter-name" },
    icon,
    screenReaderState,
    chapterLabel(chapter.slug),
  );

  const link = el(
    "a",
    { class: "chapter-row", href: chapterHref(series.slug, chapter.slug) },
    el("span", { class: "chapter-index" }, String(index + 1).padStart(2, "0")),
    name,
    el("span", { class: "chapter-count" }, pageCountLabel(chapter.pages.length)),
  );

  const toggle = el("button", { class: "chapter-toggle", type: "button" });
  const item = el("li", { class: "chapter-item" }, link, toggle);

  const refresh = (): void => {
    const state = getChapterState(series.slug, chapter.slug);
    const isRead = state === "read";

    item.dataset.state = state;
    icon.textContent = STATE_ICONS[state];
    screenReaderState.textContent = STATE_LABELS[state];

    toggle.textContent = isRead ? "○" : "✓";
    toggle.setAttribute("aria-pressed", String(isRead));
    toggle.setAttribute(
      "aria-label",
      isRead
        ? `Marcar ${chapterLabel(chapter.slug)} como no visto`
        : `Marcar ${chapterLabel(chapter.slug)} como leído`,
    );
    toggle.title = isRead ? "Marcar como no visto" : "Marcar como leído";
  };

  toggle.addEventListener("click", () => {
    toggleChapterRead(series.slug, chapter.slug);
    refresh();
    onChange();
  });

  refresh();
  return item;
}

export function renderSeries(series: Series): HTMLElement {
  document.title = `${series.title} — Panelio`;

  const card = continueCard(series);
  const refreshCard = (): void => card?.refresh();

  const list =
    series.chapters.length === 0
      ? el("p", { class: "muted" }, "Esta serie todavía no tiene capítulos.")
      : el(
          "ol",
          { class: "chapter-list" },
          ...series.chapters.map((chapter, index) =>
            chapterRow(series, chapter, index, refreshCard),
          ),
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
    card ? card.element : null,
    el("h2", { class: "section-title" }, "Capítulos"),
    list,
  );
}
