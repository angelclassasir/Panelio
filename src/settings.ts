import { storage } from "./storage";
import { isRecord } from "./util";

export const READER_WIDTHS = [600, 800, 1000] as const;
export type ReaderWidth = (typeof READER_WIDTHS)[number];
export type ThemeSetting = "dark" | "light" | "system";

export interface Settings {
  width: ReaderWidth;
  theme: ThemeSetting;
  tapToHideBar: boolean;
}

const KEY = "settings";
const DEFAULT_SETTINGS: Settings = { width: 800, theme: "dark", tapToHideBar: true };

let current: Settings = DEFAULT_SETTINGS;
let initialized = false;
let lightMedia: MediaQueryList | null = null;

export function getSettings(): Settings {
  return current;
}

export function initSettings(): Settings {
  if (initialized) return current;
  initialized = true;

  current = readSettings();
  applySettings();

  lightMedia = window.matchMedia("(prefers-color-scheme: light)");
  lightMedia.addEventListener("change", onSystemThemeChange);

  return current;
}

export function updateSettings(patch: Partial<Settings>): Settings {
  current = { ...current, ...patch };
  storage.set(KEY, current);
  applySettings();
  return current;
}

function onSystemThemeChange(): void {
  if (current.theme === "system") applySettings();
}

/** Applies settings to CSS variables on <html>. */
export function applySettings(): void {
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(current.theme);
  root.style.setProperty("--reader-width", `${current.width}px`);
}

function resolveTheme(theme: ThemeSetting): "dark" | "light" {
  if (theme !== "system") return theme;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function readSettings(): Settings {
  const value = storage.get<unknown>(KEY, null);
  if (!isRecord(value)) return DEFAULT_SETTINGS;

  return {
    width: parseWidth(value.width),
    theme: parseTheme(value.theme),
    tapToHideBar: typeof value.tapToHideBar === "boolean" ? value.tapToHideBar : DEFAULT_SETTINGS.tapToHideBar,
  };
}

function parseWidth(value: unknown): ReaderWidth {
  if (typeof value === "number") {
    const match = READER_WIDTHS.find((width) => width === value);
    if (match) return match;
  }
  return DEFAULT_SETTINGS.width;
}

function parseTheme(value: unknown): ThemeSetting {
  if (value === "dark" || value === "light" || value === "system") return value;
  return DEFAULT_SETTINGS.theme;
}
