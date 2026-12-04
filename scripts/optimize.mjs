/**
 * Converts raw pages from incoming/ to WebP and moves them into the content tree.
 *
 * Usage: node scripts/optimize.mjs <series-slug> <chapter-slug>
 *   node scripts/optimize.mjs demo-series chapter-001
 *
 * Output: public/content/<series-slug>/<chapter-slug>/001.webp, 002.webp, ...
 * (continues numbering after any pages already in that folder)
 *
 * An existing page name is never overwritten: pages are served with a one-year
 * immutable cache, so replacing `003.webp` would leave readers on the old image.
 *
 * Originals in incoming/ are deleted only after every conversion succeeded.
 */
import { readdir, unlink, mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { assertPageNameFree } from "./lib/content.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const INCOMING_DIR = path.join(ROOT, "incoming");
const CONTENT_DIR = path.join(ROOT, "public", "content");

const INPUT_EXT = new Set([".png", ".jpg", ".jpeg"]);
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_WIDTH = 1080;
const QUALITY = 82;
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

const USAGE = [
  "Usage: node scripts/optimize.mjs <series-slug> <chapter-slug>",
  "",
  "  <series-slug>   lowercase letters, digits and dashes (e.g. demo-series)",
  "  <chapter-slug>  lowercase letters, digits and dashes (e.g. chapter-001)",
  "",
  "  Reads PNG/JPG/JPEG from incoming/ and writes WebP (quality 82, max width 1080)",
  "  to public/content/<series-slug>/<chapter-slug>/001.webp, 002.webp, ...",
].join("\n");

function fail(message) {
  console.error(`Error: ${message}\n\n${USAGE}`);
  process.exit(1);
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

const args = process.argv.slice(2);
if (args.length === 0) fail("missing arguments");
if (args.length !== 2) fail(`expected 2 arguments, received ${args.length}`);

const [seriesSlug, chapterSlug] = args;
for (const [label, value] of [["series-slug", seriesSlug], ["chapter-slug", chapterSlug]]) {
  if (!SLUG_RE.test(value)) {
    fail(`${label} "${value}" is invalid (use lowercase letters, digits and dashes)`);
  }
}

let entries;
try {
  entries = await readdir(INCOMING_DIR, { withFileTypes: true });
} catch {
  fail(`incoming folder not found at ${INCOMING_DIR}`);
}

const inputs = entries
  .filter((entry) => entry.isFile() && INPUT_EXT.has(path.extname(entry.name).toLowerCase()))
  .map((entry) => entry.name)
  .sort((a, b) => collator.compare(a, b));

if (inputs.length === 0) {
  fail(`no PNG/JPG/JPEG files in ${INCOMING_DIR}`);
}

const outDir = path.join(CONTENT_DIR, seriesSlug, chapterSlug);
await mkdir(outDir, { recursive: true });

const existing = await readdir(outDir).catch(() => []);
let nextIndex =
  existing.reduce((max, name) => {
    const match = /^(\d+)\.webp$/i.exec(name);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0) + 1;

console.log(`Optimizing ${inputs.length} file(s) from incoming/`);
console.log(`  -> public/content/${seriesSlug}/${chapterSlug}/ (starting at ${String(nextIndex).padStart(3, "0")}.webp)\n`);

const results = [];
const failures = [];

for (const input of inputs) {
  const source = path.join(INCOMING_DIR, input);
  const index = String(nextIndex).padStart(3, "0");
  const target = path.join(outDir, `${index}.webp`);

  try {
    await assertPageNameFree(target);
    const sourceSize = (await stat(source)).size;
    const info = await sharp(source)
      .rotate()
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp({ quality: QUALITY })
      .toFile(target);

    results.push({ input, index, target, sourceSize, outputSize: info.size, width: info.width, height: info.height });
    console.log(`  ok   ${index}.webp  ${info.width}x${info.height}  ${formatBytes(info.size)}  <- ${input} (${formatBytes(sourceSize)})`);
    nextIndex += 1;
  } catch (error) {
    failures.push({ input, message: error.message });
    console.error(`  FAIL ${input}: ${error.message}`);
  }
}

console.log("");
if (failures.length > 0) {
  console.error(`${failures.length} file(s) failed. Originals in incoming/ were kept.`);
  console.error("Fix or remove the failing files, then run the command again.");
  process.exit(1);
}

let deleted = 0;
for (const result of results) {
  try {
    await unlink(path.join(INCOMING_DIR, result.input));
    deleted += 1;
  } catch (error) {
    console.warn(`  ! could not delete incoming/${result.input}: ${error.message}`);
  }
}

const before = results.reduce((sum, r) => sum + r.sourceSize, 0);
const after = results.reduce((sum, r) => sum + r.outputSize, 0);
const saved = before > 0 ? Math.round((1 - after / before) * 100) : 0;

console.log(`Done: ${results.length} page(s) written to public/content/${seriesSlug}/${chapterSlug}/`);
console.log(`  ${formatBytes(before)} -> ${formatBytes(after)} (${saved}% smaller)`);
console.log(`  ${deleted} original(s) removed from incoming/`);
console.log("\nNext: npm run build (regenerates public/manifest.json).");
