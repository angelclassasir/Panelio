/**
 * Builds public/manifest.json from the local content folder.
 *
 * Layout: public/content/<series>/<chapter>/<page>.webp
 * Output: { generatedAt, series: [{ slug, title, description, status, cover, chapters: [{ slug, pages: [{ path, width, height }] }] }] }
 *
 * Content is local-only (gitignored). An empty or missing content folder is valid
 * and produces an empty manifest.
 */
import { readdir, readFile, stat, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const CONTENT_DIR = path.join(ROOT, "public", "content");
const OUT_FILE = path.join(ROOT, "public", "manifest.json");

const IMAGE_EXT = new Set([".webp", ".png", ".jpg", ".jpeg", ".avif"]);
const COVER_EXT = [".webp", ".png", ".jpg", ".jpeg", ".avif"];
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const sortNatural = (a, b) => collator.compare(a, b);

async function isDirectory(p) {
  try {
    return (await stat(p)).isDirectory();
  } catch {
    return false;
  }
}

async function isFile(p) {
  try {
    return (await stat(p)).isFile();
  } catch {
    return false;
  }
}

async function readJson(p) {
  try {
    return JSON.parse(await readFile(p, "utf8"));
  } catch {
    return null;
  }
}

function prettySlug(slug) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function contentUrl(...segments) {
  return `/${["content", ...segments].map(encodeURIComponent).join("/")}`;
}

async function findCover(seriesDir, seriesSlug) {
  for (const ext of COVER_EXT) {
    const name = `cover${ext}`;
    if (await isFile(path.join(seriesDir, name))) {
      return contentUrl(seriesSlug, name);
    }
  }
  return null;
}

async function readPages(chapterDir, seriesSlug, chapterSlug) {
  let entries;
  try {
    entries = await readdir(chapterDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const files = entries
    .filter((entry) => entry.isFile() && IMAGE_EXT.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => entry.name)
    .sort(sortNatural);

  const pages = [];
  for (const file of files) {
    const absolute = path.join(chapterDir, file);
    try {
      const { width, height } = await sharp(absolute).metadata();
      if (!width || !height) {
        console.warn(`  ! skipped ${seriesSlug}/${chapterSlug}/${file} (no dimensions)`);
        continue;
      }
      pages.push({ path: contentUrl(seriesSlug, chapterSlug, file), width, height });
    } catch (error) {
      console.warn(`  ! skipped ${seriesSlug}/${chapterSlug}/${file} (${error.message})`);
    }
  }
  return pages;
}

async function buildSeries(seriesSlug) {
  const seriesDir = path.join(CONTENT_DIR, seriesSlug);
  const meta = (await readJson(path.join(seriesDir, "series.json"))) ?? {};

  const chapterNames = (await readdir(seriesDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("chapter-"))
    .map((entry) => entry.name)
    .sort(sortNatural);

  const chapters = [];
  for (const chapterSlug of chapterNames) {
    const pages = await readPages(path.join(seriesDir, chapterSlug), seriesSlug, chapterSlug);
    if (pages.length === 0) {
      console.warn(`  ! skipped empty chapter ${seriesSlug}/${chapterSlug}`);
      continue;
    }
    chapters.push({ slug: chapterSlug, pages });
  }

  if (chapters.length === 0) {
    console.warn(`  ! skipped series ${seriesSlug} (no chapters with pages)`);
    return null;
  }

  return {
    slug: seriesSlug,
    title: typeof meta.title === "string" && meta.title.trim() ? meta.title.trim() : prettySlug(seriesSlug),
    description: typeof meta.description === "string" ? meta.description : "",
    status: typeof meta.status === "string" && meta.status.trim() ? meta.status.trim() : "unknown",
    cover: await findCover(seriesDir, seriesSlug),
    chapters,
  };
}

async function main() {
  const seriesSlugs = (await isDirectory(CONTENT_DIR))
    ? (await readdir(CONTENT_DIR, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map((entry) => entry.name)
        .sort(sortNatural)
    : [];

  const series = [];
  for (const slug of seriesSlugs) {
    const entry = await buildSeries(slug);
    if (entry) series.push(entry);
  }

  const manifest = { generatedAt: new Date().toISOString(), series };
  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  const chapters = series.reduce((sum, s) => sum + s.chapters.length, 0);
  const pages = series.reduce((sum, s) => sum + s.chapters.reduce((n, c) => n + c.pages.length, 0), 0);
  console.log(`manifest: ${series.length} series, ${chapters} chapters, ${pages} pages -> public/manifest.json`);
}

main().catch((error) => {
  console.error(`build-manifest failed: ${error.message}`);
  process.exitCode = 1;
});
