/**
 * Content helpers shared by the optimizer and the publishing scripts.
 *
 * A chapter is valid when it holds `001.webp`, `002.webp`, ... up to N with no
 * gaps and no other file types: the reader and the manifest rely on that.
 */
import { access, readdir } from "node:fs/promises";
import path from "node:path";

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const PAGE_RE = /^(\d{3})\.webp$/i;

export async function pathExists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

/**
 * Page files are served with a one-year immutable cache, so a page name is
 * never reused: overwriting one would leave readers with the old image.
 */
export async function assertPageNameFree(target) {
  if (await pathExists(target)) {
    throw new Error(
      `${path.basename(target)} already exists in ${path.dirname(target)}; refusing to overwrite it (page files are cached as immutable)`,
    );
  }
}

/**
 * Inspects a chapter folder without touching it.
 * Returns `{ pages, errors }`; `errors` is empty when the chapter is publishable.
 */
export async function inspectChapter(chapterDir) {
  let entries;
  try {
    entries = await readdir(chapterDir, { withFileTypes: true });
  } catch {
    return { pages: 0, errors: [`chapter folder not found: ${chapterDir}`] };
  }

  const files = entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  const errors = [];

  const nonWebp = files.filter((name) => path.extname(name).toLowerCase() !== ".webp");
  if (nonWebp.length > 0) {
    errors.push(`only .webp pages are allowed, found: ${nonWebp.sort().join(", ")}`);
  }

  const numbers = [];
  const malformed = [];
  for (const name of files) {
    if (path.extname(name).toLowerCase() !== ".webp") continue;

    const match = PAGE_RE.exec(name);
    if (match) numbers.push(Number(match[1]));
    else malformed.push(name);
  }

  if (malformed.length > 0) {
    errors.push(
      `page names must be 001.webp, 002.webp, ...; found: ${malformed.sort().join(", ")}`,
    );
  }

  numbers.sort((a, b) => a - b);
  if (numbers.length === 0) {
    errors.push("chapter has no pages");
  } else {
    const present = new Set(numbers);
    const highest = numbers[numbers.length - 1];
    const missing = [];
    for (let index = 1; index <= highest; index += 1) {
      if (!present.has(index)) missing.push(String(index).padStart(3, "0"));
    }

    if (missing.length > 0) {
      const preview = missing.slice(0, 10).join(", ");
      errors.push(
        `numbering has gaps, missing: ${preview}${missing.length > 10 ? ", ..." : ""}`,
      );
    }
  }

  return { pages: numbers.length, errors };
}
