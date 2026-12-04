import "./style.css";
import { findChapter, findSeries, getCachedManifest, loadManifest } from "./api";
import { parseRoute, startRouter } from "./router";
import type { Manifest } from "./types";
import { renderHome } from "./views/home";
import { renderNotFound } from "./views/not-found";
import { renderReader } from "./views/reader";
import { renderSeries } from "./views/series";
import { errorView, loadingView } from "./views/states";

const root = document.querySelector<HTMLElement>("#app");
if (!root) throw new Error("No se encontró el contenedor #app.");
const app: HTMLElement = root;

let renderId = 0;

function mount(view: HTMLElement): void {
  app.replaceChildren(view);
  window.scrollTo(0, 0);
}

async function render(): Promise<void> {
  const id = ++renderId;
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

  mount(
    renderReader(
      series,
      found.chapter,
      series.chapters[found.index - 1],
      series.chapters[found.index + 1],
    ),
  );
}

if (!window.location.hash) {
  window.history.replaceState(null, "", "#/");
}

startRouter(() => void render());
