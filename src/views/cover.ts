import { el } from "../dom";
import type { Series } from "../types";

/** Cover image with a typographic fallback when the series has none. */
export function seriesCover(series: Series, className: string): HTMLElement {
  if (!series.cover) {
    return el(
      "div",
      { class: `${className} cover-fallback`, "aria-hidden": "true" },
      series.title.slice(0, 1).toUpperCase(),
    );
  }

  return el(
    "div",
    { class: className },
    el("img", {
      src: series.cover,
      alt: `Portada de ${series.title}`,
      loading: "lazy",
      decoding: "async",
    }),
  );
}
