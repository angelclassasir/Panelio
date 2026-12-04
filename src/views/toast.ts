import { el } from "../dom";

/** Discreet, one-off notice used when storage stops working. */
export function showStorageToast(): void {
  if (document.querySelector(".toast")) return;

  const toast = el(
    "div",
    { class: "toast", role: "status" },
    el(
      "p",
      {},
      "No se pudo guardar el progreso en este navegador. La lectura sigue funcionando.",
    ),
  );

  document.body.append(toast);
  window.setTimeout(() => toast.remove(), 8000);
}
