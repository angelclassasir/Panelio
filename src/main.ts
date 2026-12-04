import "./style.css";
import { findChapter, findSeries, getCachedManifest, loadManifest } from "./api";
import { consumeResume } from "./progress";
import { createReaderSession, type ReaderSession } from "./reader/session";
import { parseRoute, startRouter } from "./router";
import { initSettings } from "./settings";
import { onStorageWarning } from "./storage";
import type { Manifest } from "./types";
import { renderHome } from "./views/home";
import { renderNotFound } from "./views/not-found";
import { renderSeries } from "./views/series";
import { errorView, loadingView } from "./views/states";
import { showStorageToast } from "./views/toast";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("No se encontró el contenedor #app.");
const app: HTMLElement = root;

onStorageWarning(showStorageToast);
initSettings();

let renderId = 0;
let firstRender = true;
let activeSession: ReaderSession | null = null;

function mount(view: HTMLElement): void {
  app.replaceChildren(view);
  window.scrollTo(0, 0);
}

function stopSession(): void {
  activeSession?.destroy();
  activeSession = null;
}

async function render(): Promise<void> {
  const id = ++renderId;
  const isInitialRender = firstRender;
  firstRender = false;

  stopSession();

  const route = parseRoute(window.location.hash);

  if (route.name === "notFound") {
    mount(renderNotFound(route.path));
    return;
  }

  const cached = getCachedManifest();
  if (!cached) mount(loadingView());

  let manifest: Manifest;
  try {
    manifest = cached ?? (await loadManifest());
  } catch (error) {
    if (id !== renderId) return;
    const message = error instanceof Error ? error.message : "Error inesperado.";
    mount(errorView(message, () => void render()));
    return;
  }

  if (id !== renderId) return;

  if (route.name === "home") {
    mount(renderHome(manifest));
    return;
  }

  if (route.name === "series") {
    const series = findSeries(manifest, route.slug);
    mount(series ? renderSeries(series) : renderNotFound(`s/${route.slug}`));
    return;
  }

  const series = findSeries(manifest, route.series);
  if (!series) {
    mount(renderNotFound(`s/${route.series}/${route.chapter}`));
    return;
  }

  const found = findChapter(series, route.chapter);
  if (!found) {
    mount(renderNotFound(`s/${route.series}/${route.chapter}`));
    return;
  }

  const session = createReaderSession(series, found.chapter, found.index, {
    resume: isInitialRender || consumeResume(series.slug),
  });

  activeSession = session;
  mount(session.element);
  session.start();
}

if (!window.location.hash) {
  window.history.replaceState(null, "", "#/");
}

startRouter(() => void render());
