/**
 * Deploy pipeline shared by `npm run deploy` and `npm run publish-chapter`.
 *
 * Order: wrangler session -> build -> dist checks -> summary -> confirmation ->
 * upload. Nothing is uploaded when any check fails, and `--dry-run` stops right
 * before the upload.
 */
import { spawn } from "node:child_process";
import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import {
  PAGES_BRANCH,
  PAGES_FILE_LIMIT,
  PAGES_FILE_SIZE_LIMIT,
  PAGES_PROJECT,
} from "../config.mjs";
import { pathExists } from "./content.mjs";

export const ROOT = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
export const DIST_DIR = path.join(ROOT, "dist");
const LOCAL_WRANGLER = path.join(ROOT, "node_modules", "wrangler", "bin", "wrangler.js");

/** Local tests point this at a fake CLI; normal runs use the local wrangler. */
function wranglerEntry() {
  return process.env.PANELIO_WRANGLER_BIN || LOCAL_WRANGLER;
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function runProcess(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      cwd: ROOT,
      env: process.env,
      shell: options.shell === true,
      stdio: options.capture ? ["ignore", "pipe", "pipe"] : "inherit",
    });

    let stdout = "";
    let stderr = "";

    if (options.capture) {
      child.stdout?.on("data", (chunk) => {
        stdout += chunk;
      });
      child.stderr?.on("data", (chunk) => {
        stderr += chunk;
      });
    }

    child.on("error", (error) => {
      resolve({ code: 1, stdout, stderr: `${stderr}${error.message}` });
    });
    child.on("close", (code) => {
      resolve({ code: code ?? 1, stdout, stderr });
    });
  });
}

function runWrangler(args, options) {
  return runProcess(process.execPath, [wranglerEntry(), ...args], options);
}

/** Runs `npm run build` without depending on a POSIX shell. */
function runBuild() {
  const npmCli = process.env.npm_execpath;
  if (npmCli && /\.(?:c|m)?js$/i.test(npmCli)) {
    return runProcess(process.execPath, [npmCli, "run", "build"]);
  }

  const windows = process.platform === "win32";
  return runProcess(windows ? "npm.cmd" : "npm", ["run", "build"], { shell: windows });
}

/**
 * Checks that wrangler can authenticate. The command output is never printed:
 * it contains the account email and identifier.
 */
async function checkSession() {
  if (!process.env.PANELIO_WRANGLER_BIN && !(await pathExists(LOCAL_WRANGLER))) {
    throw new Error("wrangler no está instalado. Ejecuta: npm install");
  }

  const result = await runWrangler(["whoami"], { capture: true });
  const output = `${result.stdout}\n${result.stderr}`;

  if (result.code !== 0 || !/you are logged in/i.test(output)) {
    throw new Error(
      [
        "No hay sesión de wrangler en esta máquina.",
        "",
        "Inicia sesión y vuelve a intentarlo:",
        "",
        "  npx wrangler login",
      ].join("\n"),
    );
  }
}

async function walkDist() {
  let entries;
  try {
    entries = await readdir(DIST_DIR, { recursive: true, withFileTypes: true });
  } catch {
    return { files: 0, bytes: 0, largest: { path: "", size: 0 }, oversized: [] };
  }

  let files = 0;
  let bytes = 0;
  let largest = { path: "", size: 0 };
  const oversized = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;

    const parent = entry.parentPath ?? entry.path;
    const absolute = path.join(parent, entry.name);
    const relative = path.relative(DIST_DIR, absolute).split(path.sep).join("/");
    const size = (await stat(absolute)).size;

    files += 1;
    bytes += size;
    if (size > largest.size) largest = { path: relative, size };
    if (size > PAGES_FILE_SIZE_LIMIT) oversized.push({ path: relative, size });
  }

  return { files, bytes, largest, oversized };
}

/**
 * Verifies the built folder and returns a report. `expect` makes sure a given
 * chapter really reached the manifest before uploading.
 */
export async function inspectDist(expect = null) {
  const problems = [];
  const manifestPath = path.join(DIST_DIR, "manifest.json");

  if (!(await pathExists(manifestPath))) problems.push("falta dist/manifest.json");
  for (const name of ["_headers", "robots.txt"]) {
    if (!(await pathExists(path.join(DIST_DIR, name)))) problems.push(`falta dist/${name}`);
  }

  let manifest = null;
  if (await pathExists(manifestPath)) {
    try {
      manifest = JSON.parse(await readFile(manifestPath, "utf8"));
    } catch {
      problems.push("dist/manifest.json no es JSON válido");
    }
  }

  if (manifest) {
    if (!Array.isArray(manifest.series) || manifest.series.length === 0) {
      problems.push("dist/manifest.json no tiene series: public/content/ está vacío");
    } else {
      for (const series of manifest.series) {
        if (!Array.isArray(series.chapters) || series.chapters.length === 0) {
          problems.push(`la serie ${series.slug} no tiene capítulos`);
          continue;
        }
        for (const chapter of series.chapters) {
          if (!Array.isArray(chapter.pages) || chapter.pages.length === 0) {
            problems.push(`el capítulo ${series.slug}/${chapter.slug} no tiene páginas`);
          }
        }
      }

      if (
        expect &&
        !manifest.series.some(
          (series) =>
            series.slug === expect.series &&
            series.chapters.some((chapter) => chapter.slug === expect.chapter),
        )
      ) {
        problems.push(`${expect.series}/${expect.chapter} no aparece en dist/manifest.json`);
      }
    }
  }

  const stats = await walkDist();
  const chapters = manifest?.series?.reduce((sum, s) => sum + s.chapters.length, 0) ?? 0;
  const pages =
    manifest?.series?.reduce(
      (sum, s) => sum + s.chapters.reduce((count, c) => count + c.pages.length, 0),
      0,
    ) ?? 0;

  return { problems, manifest, stats, series: manifest?.series?.length ?? 0, chapters, pages };
}

function printSummary(report) {
  const { stats } = report;
  console.log("");
  console.log(`Proyecto:   ${PAGES_PROJECT} (rama ${PAGES_BRANCH})`);
  console.log(
    `Contenido:  ${report.series} serie(s), ${report.chapters} capítulo(s), ${report.pages} página(s)`,
  );
  console.log(`dist/:      ${stats.files} fichero(s), ${formatBytes(stats.bytes)}`);
  if (stats.largest.size > 0) {
    console.log(`Mayor:      ${stats.largest.path} (${formatBytes(stats.largest.size)})`);
  }

  if (stats.files > PAGES_FILE_LIMIT) {
    console.warn(
      `\nAviso: dist/ tiene ${stats.files} ficheros y el límite de Pages es ${PAGES_FILE_LIMIT}.`,
    );
  }
  for (const file of stats.oversized) {
    console.warn(
      `Aviso: ${file.path} pesa ${formatBytes(file.size)}; el límite de Pages es 20 MB por fichero.`,
    );
  }
  console.log("");
}

async function confirm(question) {
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await readline.question(`${question} (s/N) `)).trim().toLowerCase();
    return ["s", "si", "sí", "y", "yes"].includes(answer);
  } catch {
    return false;
  } finally {
    readline.close();
  }
}

export function deployCommand() {
  return ["pages", "deploy", "dist", "--project-name", PAGES_PROJECT, "--branch", PAGES_BRANCH];
}

/**
 * Full deploy flow. Throws with a readable message when a check fails.
 * `--dry-run` runs every check, prints the wrangler command and stops: no
 * prompt, no upload, exit code 0.
 */
export async function runDeploy({ dryRun = false, yes = false, expect = null } = {}) {
  await checkSession();

  console.log("Construyendo dist/ ...\n");
  const build = await runBuild();
  if (build.code !== 0) {
    throw new Error(`la construcción falló (código ${build.code})`);
  }

  const report = await inspectDist(expect);
  if (report.problems.length > 0) {
    throw new Error(
      ["dist/ no está listo para desplegar:", ...report.problems.map((p) => `  - ${p}`)].join("\n"),
    );
  }

  printSummary(report);

  const args = deployCommand();
  const printable = `npx wrangler ${args.join(" ")}`;
  const directory = `${path.relative(ROOT, DIST_DIR).split(path.sep).join("/")}/`;

  if (dryRun) {
    console.log("Comando que se ejecutaría:");
    console.log(`  ${printable}`);
    console.log("");
    console.log(`Proyecto:   ${PAGES_PROJECT}`);
    console.log(`Rama:       ${PAGES_BRANCH}`);
    console.log(`Directorio: ${directory}`);
    console.log("");
    console.log("(dry-run) No se ha pedido confirmación y no se ha subido nada.");
    return { cancelled: false, deployed: false, dryRun: true, report };
  }

  if (!yes) {
    const ok = await confirm("¿Subir todo dist/ a Cloudflare Pages?");
    if (!ok) return { cancelled: true, deployed: false, report };
  }

  console.log(`Ejecutando: ${printable}\n`);
  const result = await runWrangler(args);
  if (result.code !== 0) {
    throw new Error(`wrangler pages deploy falló (código ${result.code})`);
  }

  return { cancelled: false, deployed: true, dryRun: false, report };
}
