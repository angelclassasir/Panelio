/**
 * Keeps the "Project status" block of the README in sync after a deploy.
 *
 * The block is delimited by HTML comments so the script can replace it without
 * parsing Markdown. The manifest is the source of truth: whatever reached
 * dist/ is what is live.
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
const README = path.join(ROOT, "README.md");
const START = "<!-- published:start -->";
const END = "<!-- published:end -->";

export function formatStatusBlock(manifest, date = new Date().toISOString().slice(0, 10), eol = "\n") {
  const series = manifest.series;
  const chapters = series.flatMap((entry) =>
    entry.chapters.map((chapter) => `${entry.slug}/${chapter.slug}`),
  );

  const seriesText =
    series.length === 0
      ? "none yet"
      : series.map((entry) => `${entry.title} (\`${entry.slug}\`)`).join(", ");
  const chaptersText =
    chapters.length === 0
      ? "none yet"
      : `${chapters.length} — ${chapters.map((slug) => `\`${slug}\``).join(", ")}`;

  return [
    START,
    `- Series published: ${seriesText}.`,
    `- Chapters published: ${chaptersText}.`,
    `- Last deploy: ${date}.`,
    END,
  ].join(eol);
}

/** Rewrites the status block. Returns true when the file changed. */
export async function updateReadmeStatus(manifest) {
  const text = await readFile(README, "utf8");
  const start = text.indexOf(START);
  const end = text.indexOf(END);

  if (start === -1 || end === -1 || end < start) {
    throw new Error("README.md no tiene los marcadores de estado (<!-- published:start/end -->)");
  }

  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const next = text.slice(0, start) + formatStatusBlock(manifest, undefined, eol) + text.slice(end + END.length);

  if (next === text) return false;
  await writeFile(README, next, "utf8");
  return true;
}
