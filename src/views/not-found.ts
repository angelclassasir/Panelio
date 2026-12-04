import { el } from "../dom";
import { sitePage } from "./layout";

export function renderNotFound(path: string): HTMLElement {
  document.title = "Página no encontrada — Panelio";

  return sitePage(
    el(
      "section",
      { class: "state" },
      el("p", { class: "eyebrow" }, "Error 404"),
      el("h1", {}, "Esta página no existe"),
      el("p", { class: "mono muted" }, path ? `#/${path}` : window.location.hash),
      el("a", { class: "button", href: "#/" }, "Volver al inicio"),
    ),
  );
}
