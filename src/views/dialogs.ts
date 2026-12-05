import { el } from "../dom";
import {
  READER_WIDTHS,
  getSettings,
  type Settings,
  type ThemeSetting,
} from "../settings";

const THEME_OPTIONS: { value: ThemeSetting; label: string }[] = [
  { value: "dark", label: "Oscuro" },
  { value: "light", label: "Claro" },
  { value: "system", label: "Sistema" },
];

interface SegmentOption {
  value: string;
  label: string;
}

function segmented(
  name: string,
  options: SegmentOption[],
  selected: string,
  onSelect: (value: string) => void,
): HTMLElement {
  return el(
    "div",
    { class: "segmented" },
    ...options.map((option) => {
      const input = el("input", {
        type: "radio",
        name,
        value: option.value,
      });
      input.checked = option.value === selected;
      input.addEventListener("change", () => {
        if (input.checked) onSelect(option.value);
      });

      return el("label", { class: "segment" }, input, el("span", {}, option.label));
    }),
  );
}

function switchRow(
  label: string,
  checked: boolean,
  onToggle: (checked: boolean) => void,
): HTMLElement {
  const input = el("input", { type: "checkbox" });
  input.checked = checked;
  input.addEventListener("change", () => onToggle(input.checked));

  return el("label", { class: "switch" }, input, el("span", {}, label));
}

export function createSettingsDialog(onChange: (patch: Partial<Settings>) => void): HTMLDialogElement {
  const settings = getSettings();

  const dialog = el("dialog", { class: "sheet", "aria-label": "Ajustes de lectura" });

  dialog.append(
    el(
      "form",
      { method: "dialog", class: "sheet-form" },
      el(
        "header",
        { class: "sheet-head" },
        el("h2", {}, "Ajustes de lectura"),
        el(
          "button",
          { class: "icon-button", type: "submit", value: "close", "aria-label": "Cerrar" },
          "×",
        ),
      ),
      el(
        "fieldset",
        { class: "field" },
        el("legend", {}, "Ancho de columna"),
        segmented(
          "width",
          READER_WIDTHS.map((width) => ({ value: String(width), label: String(width) })),
          String(settings.width),
          (value) => {
            const width = READER_WIDTHS.find((candidate) => String(candidate) === value);
            if (width !== undefined) onChange({ width });
          },
        ),
      ),
      el(
        "fieldset",
        { class: "field" },
        el("legend", {}, "Tema"),
        segmented(
          "theme",
          THEME_OPTIONS,
          settings.theme,
          (value) => {
            const theme = THEME_OPTIONS.find((option) => option.value === value)?.value;
            if (theme) onChange({ theme });
          },
        ),
      ),
      el(
        "fieldset",
        { class: "field" },
        el("legend", {}, "Gestos"),
        switchRow("Ocultar la barra al tocar el lector", settings.tapToHideBar, (checked) =>
          onChange({ tapToHideBar: checked }),
        ),
      ),
      el("p", { class: "sheet-hint" }, "Se aplican al instante en este navegador."),
    ),
  );

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  return dialog;
}

const SHORTCUTS: { keys: string; action: string }[] = [
  { keys: "J / ↓", action: "Bajar" },
  { keys: "K / ↑", action: "Subir" },
  { keys: "Espacio", action: "Avanzar una pantalla" },
  { keys: "Shift + Espacio", action: "Retroceder una pantalla" },
  { keys: "← / →", action: "Capítulo anterior / siguiente" },
  { keys: "N / P", action: "Capítulo siguiente / anterior" },
  { keys: "Esc", action: "Volver a la serie" },
  { keys: "?", action: "Mostrar esta ayuda" },
];

export function createShortcutsDialog(): HTMLDialogElement {
  const dialog = el("dialog", { class: "sheet", "aria-label": "Atajos de teclado" });

  dialog.append(
    el(
      "form",
      { method: "dialog", class: "sheet-form" },
      el(
        "header",
        { class: "sheet-head" },
        el("h2", {}, "Atajos de teclado"),
        el(
          "button",
          { class: "icon-button", type: "submit", value: "close", "aria-label": "Cerrar" },
          "×",
        ),
      ),
      el(
        "dl",
        { class: "keys" },
        ...SHORTCUTS.map((shortcut) =>
          el(
            "div",
            {},
            el("dt", {}, el("kbd", {}, shortcut.keys)),
            el("dd", {}, shortcut.action),
          ),
        ),
      ),
      el("button", { class: "button", type: "submit", value: "close" }, "Cerrar"),
    ),
  );

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  return dialog;
}
