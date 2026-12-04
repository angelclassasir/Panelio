import { el } from "../dom";
import { chapterLabel } from "../format";
import type { Chapter, Page, Series } from "../types";

const MAX_RETRIES = 2;
const RETRY_DELAY = 500;

/**
 * One page slot. The frame keeps the page's aspect ratio from the manifest, so
 * a failed image still reserves its exact height.
 */
export function createPageFrame(
  page: Page,
  chapter: Chapter,
  series: Series,
  index: number,
): HTMLElement {
  const frame = el("div", {
    class: "page-frame",
    "data-page": index,
    "data-state": "loading",
    style: `aspect-ratio: ${page.width} / ${page.height};`,
  });

  mountImage(frame, page, chapter, series, index);
  return frame;
}

function mountImage(
  frame: HTMLElement,
  page: Page,
  chapter: Chapter,
  series: Series,
  index: number,
): void {
  let failures = 0;

  const image = el("img", {
    class: "reader-page",
    src: page.path,
    alt: `Página ${index + 1} de ${chapterLabel(chapter.slug)}, ${series.title}`,
    width: page.width,
    height: page.height,
    loading: "lazy",
    decoding: "async",
  });

  image.addEventListener("load", () => {
    frame.dataset.state = "ready";
  });

  image.addEventListener("error", () => {
    failures += 1;

    if (failures <= MAX_RETRIES) {
      window.setTimeout(
        () => {
          if (!frame.isConnected) return;
          image.src = `${page.path}?retry=${failures}`;
        },
        RETRY_DELAY * failures,
      );
      return;
    }

    showPlaceholder();
  });

  function showPlaceholder(): void {
    frame.dataset.state = "error";
    frame.replaceChildren(
      el(
        "div",
        { class: "page-error" },
        el("p", { class: "page-error-text" }, "No se pudo cargar esta página."),
        el(
          "button",
          {
            class: "button",
            type: "button",
            onClick: () => {
              frame.dataset.state = "loading";
              mountImage(frame, page, chapter, series, index);
            },
          },
          "Reintentar",
        ),
      ),
    );
  }

  frame.replaceChildren(image);
}
