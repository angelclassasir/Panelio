#!/usr/bin/env node
/**
 * `npm run deploy` — build, check and upload dist/ to Cloudflare Pages.
 *
 * Usage:
 *   npm run deploy                 # asks for confirmation
 *   npm run deploy -- --yes        # no confirmation
 *   npm run deploy -- --dry-run    # every check, prints the command, uploads nothing
 *
 * The Pages project name comes from scripts/config.mjs.
 */
import { runDeploy } from "./lib/deploy.mjs";

const USAGE = [
  "Usage: npm run deploy [-- --dry-run] [--yes]",
  "",
  "  --dry-run  runs every check, prints the wrangler command and exits 0",
  "             without asking for confirmation or uploading anything",
  "  --yes      skips the confirmation prompt of a real deploy",
].join("\n");

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const yes = args.includes("--yes") || args.includes("-y");
const help = args.includes("--help") || args.includes("-h");
const known = new Set(["--dry-run", "--yes", "-y", "--help", "-h"]);
const unknown = args.filter((arg) => !known.has(arg));

if (help) {
  console.log(USAGE);
  process.exit(0);
}

if (unknown.length > 0) {
  console.error(`Argumento desconocido: ${unknown.join(" ")}\n\n${USAGE}`);
  process.exit(1);
}

try {
  const result = await runDeploy({ dryRun, yes });

  if (result.cancelled) {
    console.log("Deploy cancelado. No se ha subido nada.");
    process.exitCode = 1;
  } else if (result.deployed) {
    console.log("\nDeploy completado.");
  }
} catch (error) {
  console.error(`\nError: ${error.message}`);
  process.exitCode = 1;
}
