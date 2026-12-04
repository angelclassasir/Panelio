#!/usr/bin/env node
/**
 * `npm run publish-chapter -- <serie> <capitulo>` — validate, deploy, record.
 *
 * Usage:
 *   npm run publish-chapter -- demo-series chapter-001
 *   npm run publish-chapter -- demo-series chapter-001 --yes
 *   npm run publish-chapter -- demo-series chapter-001 --dry-run
 *
 * The chapter is validated before anything is built or uploaded: folder present,
 * `001.webp` ... `NNN.webp` with no gaps, WebP only. Then the deploy flow runs
 * (confirmation included) and, only after a successful upload, the README status
 * block is updated and committed. Nothing is pushed.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { inspectChapter, SLUG_RE } from "./lib/content.mjs";
import { ROOT, runDeploy } from "./lib/deploy.mjs";
import { updateReadmeStatus } from "./lib/status.mjs";

const USAGE = [
  "Usage: npm run publish-chapter -- <serie> <capitulo> [-- --dry-run] [--yes]",
  "",
  "  <serie>     series folder in public/content/ (e.g. demo-series)",
  "  <capitulo>  chapter folder in public/content/<serie>/ (e.g. chapter-001)",
  "",
  "  --dry-run   validates and builds, prints the wrangler command, exits 0",
  "              without asking for confirmation or uploading anything",
  "  --yes       skips the confirmation prompt of a real deploy",
].join("\n");

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const yes = args.includes("--yes") || args.includes("-y");
const help = args.includes("--help") || args.includes("-h");
const flags = new Set(["--dry-run", "--yes", "-y", "--help", "-h"]);
const unknownFlags = args.filter((arg) => arg.startsWith("-") && !flags.has(arg));
const positional = args.filter((arg) => !arg.startsWith("-"));

if (help) {
  console.log(USAGE);
  process.exit(0);
}

if (unknownFlags.length > 0) {
  console.error(`Argumento desconocido: ${unknownFlags.join(" ")}\n\n${USAGE}`);
  process.exit(1);
}

if (positional.length !== 2) {
  console.error(`Se esperaban 2 argumentos y llegaron ${positional.length}.\n\n${USAGE}`);
  process.exit(1);
}

const [seriesSlug, chapterSlug] = positional;

for (const [label, value] of [
  ["serie", seriesSlug],
  ["capítulo", chapterSlug],
]) {
  if (!SLUG_RE.test(value)) {
    console.error(
      `Error: ${label} "${value}" no es válido (minúsculas, dígitos y guiones, p. ej. demo-series).`,
    );
    process.exit(1);
  }
}

const chapterDir = path.join(ROOT, "public", "content", seriesSlug, chapterSlug);
const chapter = await inspectChapter(chapterDir);

if (chapter.errors.length > 0) {
  console.error(`\nEl capítulo ${seriesSlug}/${chapterSlug} no se puede publicar:\n`);
  for (const error of chapter.errors) console.error(`  - ${error}`);
  console.error("\nNo se ha construido, desplegado ni modificado nada.");
  process.exit(1);
}

console.log(
  `Capítulo ${seriesSlug}/${chapterSlug}: ${chapter.pages} página(s) .webp numeradas sin huecos.`,
);

function runGit(gitArgs) {
  return new Promise((resolve) => {
    const child = spawn("git", gitArgs, { cwd: ROOT, stdio: "inherit" });
    child.on("error", (error) => resolve({ code: 1, message: error.message }));
    child.on("close", (code) => resolve({ code: code ?? 1 }));
  });
}

try {
  const result = await runDeploy({ dryRun, yes, expect: { series: seriesSlug, chapter: chapterSlug } });

  if (result.cancelled) {
    console.log("Publicación cancelada. No se ha desplegado ni modificado nada.");
    process.exit(1);
  }

  if (result.dryRun) {
    console.log("(dry-run) No se ha desplegado ni actualizado el README.");
    process.exit(0);
  }

  const changed = await updateReadmeStatus(result.report.manifest);
  if (!changed) {
    console.log("El README ya reflejaba este estado; no hay commit nuevo.");
    process.exit(0);
  }

  const added = await runGit(["add", "README.md"]);
  if (added.code !== 0) throw new Error("no se pudo preparar README.md para el commit");

  const committed = await runGit(["commit", "-m", `docs: publish ${seriesSlug}/${chapterSlug}`]);
  if (committed.code !== 0) {
    throw new Error("el deploy terminó, pero el commit del README falló; revísalo a mano");
  }

  console.log("README actualizado y commiteado (sin push).");
} catch (error) {
  console.error(`\nError: ${error.message}`);
  process.exitCode = 1;
}
