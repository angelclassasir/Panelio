/**
 * Single source of truth for the Cloudflare Pages deployment.
 *
 * The project name lives here and nowhere else: `npm run deploy` and
 * `npm run publish-chapter` read it from this module, and the README points at
 * this file. Change it here if the Pages project is renamed.
 */
export const PAGES_PROJECT = "panelio-plus";
export const PAGES_BRANCH = "main";

/** Cloudflare Pages limits that produce a warning before uploading. */
export const PAGES_FILE_LIMIT = 18_000;
export const PAGES_FILE_SIZE_LIMIT = 20 * 1024 * 1024;
