import type { Chapter, Manifest, Page, Series } from "./types";

const MANIFEST_URL = "/manifest.json";

let cached: Manifest | null = null;
let pending: Promise<Manifest> | null = null;

export function getCachedManifest(): Manifest | null {
  return cached;
}

/** Loads /manifest.json once; concurrent calls share the same request. */
export function loadManifest(): Promise<Manifest> {
  if (pending) return pending;

  pending = requestManifest()
    .then((manifest) => {
      cached = manifest;
      return manifest;
    })
    .catch((error: unknown) => {
      pending = null;
      throw error;
    });

  return pending;
}

export function findSeries(manifest: Manifest, slug: string): Series | undefined {
  return manifest.series.find((series) => series.slug === slug);
}

export function findChapter(
  series: Series,
  slug: string,
): { chapter: Chapter; index: number } | undefined {
  const index = series.chapters.findIndex((chapter) => chapter.slug === slug);
  if (index === -1) return undefined;

  const chapter = series.chapters[index];
  if (!chapter) return undefined;

  return { chapter, index };
}

async function requestManifest(): Promise<Manifest> {
  let response: Response;
  try {
    response = await fetch(MANIFEST_URL, {
      headers: { accept: "application/json" },
      cache: "no-cache",
    });
  } catch {
    throw new Error("No se pudo conectar con el servidor del manifiesto.");
  }

  if (!response.ok) {
    throw new Error(`El manifiesto no está disponible (HTTP ${response.status}).`);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error("El manifiesto no es un JSON válido.");
  }

  return parseManifest(data);
}

function parseManifest(data: unknown): Manifest {
  if (!isRecord(data) || !Array.isArray(data.series)) {
    throw new Error("El manifiesto no tiene el formato esperado.");
  }

  return {
    generatedAt: typeof data.generatedAt === "string" ? data.generatedAt : "",
    series: data.series.map((series, index) => parseSeries(series, index)),
  };
}

function parseSeries(value: unknown, index: number): Series {
  if (!isRecord(value)) {
    throw new Error(`Serie ${index + 1} del manifiesto inválida.`);
  }

  const slug = requireString(value.slug, `Serie ${index + 1} sin slug`);
  const chapters = Array.isArray(value.chapters) ? value.chapters.map(parseChapter) : [];

  return {
    slug,
    title: optionalString(value.title) ?? slug,
    description: optionalString(value.description) ?? "",
    status: optionalString(value.status) ?? "unknown",
    cover: optionalString(value.cover),
    chapters,
  };
}

function parseChapter(value: unknown): Chapter {
  if (!isRecord(value)) throw new Error("Capítulo inválido en el manifiesto.");

  const slug = requireString(value.slug, "Capítulo sin slug");
  const pages = Array.isArray(value.pages) ? value.pages.map(parsePage) : [];

  return { slug, pages };
}

function parsePage(value: unknown): Page {
  if (!isRecord(value)) throw new Error("Página inválida en el manifiesto.");

  const path = requireString(value.path, "Página sin ruta");
  const width = requireDimension(value.width, path);
  const height = requireDimension(value.height, path);

  return { path, width, height };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== "string" || value.length === 0) throw new Error(message);
  return value;
}

function requireDimension(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new Error(`Dimensiones inválidas para ${path}.`);
  }
  return value;
}
