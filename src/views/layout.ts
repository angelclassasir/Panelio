import { el, type Child } from "../dom";

/** Standard page chrome used by every screen except the reader. */
export function sitePage(...children: Child[]): HTMLElement {
  return el(
    "div",
    { class: "page" },
    el(
      "header",
      { class: "site-header" },
      el("a", { class: "brand", href: "#/" }, "Panelio"),
      el("span", { class: "site-tag" }, "Lector personal"),
    ),
    el("main", { class: "site-main" }, ...children),
    el(
      "footer",
      { class: "site-footer" },
      el("span", {}, "Contenido local, nunca en el repositorio."),
    ),
  );
}
