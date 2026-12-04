import { el } from "../dom";
import { sitePage } from "./layout";

export function loadingView(): HTMLElement {
  return sitePage(
    el(
      "div",
      { class: "state", role: "status", "aria-live": "polite" },
      el("p", { class: "loading-text" }, "Cargando biblioteca…"),
    ),
  );
}

export function errorView(message: string, onRetry: () => void): HTMLElement {
  return sitePage(
    el(
      "section",
      { class: "state", role: "alert" },
      el("p", { class: "eyebrow" }, "Error"),
      el("h1", {}, "No se pudo cargar la biblioteca"),
      el("p", {}, message),
      el("button", { class: "button", type: "button", onClick: onRetry }, "Reintentar"),
    ),
  );
}
