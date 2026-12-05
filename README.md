# Panelio

> A personal, private webtoon / manhwa reader. Static site, no accounts, no
> analytics, no third-party services. The artwork is my own original,
> AI-generated material and stays out of this repository.

Panelio turns a local folder of page images into a fast, distraction-free reading
site. The repository holds the code only; the pages live on my machine and are
uploaded straight to Cloudflare Pages on deploy.

## Stack

- Vite + TypeScript, vanilla DOM (no framework, no UI library)
- Plain CSS with custom properties
- ESM Node scripts, `sharp` for image work, `wrangler` for deploys
- Output: a fully static `dist/`

## Folder layout

```
.
├── index.html                  entry point, mounts #app
├── src/
│   ├── main.ts                 bootstrap and route rendering
│   ├── router.ts               hash routes
│   ├── api.ts                  manifest fetch, validation, lookups
│   ├── types.ts                Manifest / Series / Chapter / Page
│   ├── format.ts               Spanish labels (chapter, status, counts)
│   ├── links.ts                hash hrefs for series and chapters
│   ├── dom.ts                  small element builder
│   ├── storage.ts              localStorage adapter with in-memory fallback
│   ├── progress.ts             chapter states (unseen/opened/read) and scroll ratios
│   ├── settings.ts             column width + theme, applied as CSS vars
│   ├── util.ts                 clamp and throttle
│   ├── reader/
│   │   └── session.ts          chapter reader: state marking, scroll, shortcuts
│   ├── style.css               design tokens and all styles
│   └── views/                  one module per screen
│       ├── layout.ts           page chrome
│       ├── home.ts             library
│       ├── series.ts           series page + continue card
│       ├── reader.ts           reader chrome and chapter sections
│       ├── dialogs.ts          settings and shortcuts panels
│       ├── not-found.ts        404
│       ├── states.ts           loading and error
│       └── cover.ts            cover image with fallback
├── scripts/
│   ├── config.mjs              Pages project name (single source of truth)
│   ├── build-manifest.mjs      scans content/, writes public/manifest.json
│   ├── optimize.mjs            incoming/ -> WebP pages in public/content/
│   ├── deploy.mjs              build + checks + confirmation + upload
│   ├── publish-chapter.mjs     validate chapter + deploy + README commit
│   └── lib/                    shared content, deploy and README status helpers
├── public/
│   ├── content/                local-only artwork (gitignored)
│   │   ├── .gitkeep
│   │   ├── README.md
│   │   └── <series-slug>/
│   │       ├── series.json     { title, description, status }
│   │       ├── cover.webp
│   │       └── chapter-001/
│   │           ├── 001.webp
│   │           └── 002.webp
│   └── manifest.json           generated, gitignored
├── incoming/                   raw PNG/JPG drops (gitignored)
├── dist/                       build output (gitignored)
├── AGENTS.md                   permanent rules for agent sessions
└── README.md
```

## Routes

Hash routing, no dependencies:

| Route                              | Screen                                                |
| ---------------------------------- | ----------------------------------------------------- |
| `#/`                               | Library: every series with its cover and title         |
| `#/s/<series-slug>`                | Series: cover, title, description and chapter list     |
| `#/s/<series-slug>/<chapter-slug>` | Reader: vertical pages plus previous / next chapter    |
| anything else                      | 404 screen with a link back home                       |

`/manifest.json` is fetched once per session and validated at runtime. The
reader keeps the real page width and height on every image, so the layout does
not jump while pages load.

## Reading

- **One chapter at a time.** The reader never appends the next chapter: each
  chapter loads on its own, at the top (or at the saved position when it was
  opened and is still in progress).
- **Navigation.** `ArrowRight` / `ArrowLeft` and `N` / `P` move between
  chapters, `Esc` goes back to the series. The top bar and the bar at the end of
  the chapter both offer Previous, Next and Back to series. Previous is disabled
  on the first chapter and the last chapter shows "Último capítulo disponible"
  instead of Next. Keys are ignored while typing, with a modifier pressed or
  when a dialog is open.
- **Chapter state: unseen, in progress, read.** A chapter turns *in progress*
  (yellow, half-filled circle) as soon as the reader opens it, and *read*
  (green, check) once its second-to-last or last page enters the viewport — a
  single-page chapter is read when that page is seen. Reading never reverts on
  scroll back or on reopening, and the three states are independent per chapter.
  The series page also offers a small button to toggle each chapter by hand
  without navigating: read becomes unseen (which also clears the in-progress
  state and the saved position) and anything else becomes read.
- **Continue.** The library card and the series page open the chapter after the
  highest read chapter in series order, not the last one viewed; in-progress
  chapters do not count. With nothing read they open the first chapter; when the
  last chapter is read the label becomes "Al día" and opens that last chapter.
- **Silent position.** The scroll ratio of chapters in progress is saved quietly
  and restored when you come back; read chapters always open at the top. No page
  numbers, progress bars or save notices are displayed.
- **Settings.** The `Aa` panel changes the column width (600 / 800 / 1000 px),
  the theme (dark / light / system) and whether tapping the page hides the bar.
  Unknown or legacy setting keys are ignored.
- **Shortcuts.** `J` / `K` or arrows scroll, `Space` advances a screen,
  `Shift + Space` goes back, `←` / `→` and `N` / `P` change chapter, `Esc`
  returns to the series and `?` shows the help. Shortcuts are ignored while
  typing in an input.
- **Tap to hide.** Tapping the page toggles the reader bar (disabled in the
  `Aa` panel if you prefer it always visible).
- **Failures stay local.** A broken page is retried twice and then replaced by a
  placeholder of the same height with a `Reintentar` button.

Storage is isolated behind `src/storage.ts` (`get` / `set` / `remove`). Swapping
it for another backend (IndexedDB, remote sync, ...) only touches that file. Data
lives under the `panelio:` prefix in `localStorage`; when storage is blocked or
full the reader keeps working in memory without interrupting the reading.

## Accessibility

- Native `<dialog>` panels (focus trapped and returned on close), `aria-label`
  on every icon button and a visible `:focus-visible` ring.
- Pages are announced as "Página N de Capítulo M, Serie".
- Text and controls meet WCAG AA contrast in both themes.
- `prefers-reduced-motion` removes the smooth scroll and CSS transitions.
- Touch targets are at least 44 px and layouts respect `safe-area-inset` and
  `100dvh` on phones.

## Privacy

- `noindex, nofollow` meta tag and `public/robots.txt` with `Disallow: /`.
- `public/_headers` adds `X-Robots-Tag: noindex, nofollow` on every response,
  `Cache-Control: no-cache` for `/manifest.json` and a one-year immutable cache
  for `/content/*`.

## Development

```bash
npm run dev      # regenerates the manifest, starts Vite
npm run build    # regenerates the manifest, type-checks, builds dist/
npm run preview  # serves the built dist/
```

Local end-to-end checks live in `scripts/dev/e2e.mjs` (gitignored). They drive
headless Chrome against `npm run preview` and cover the reader, chapter states,
navigation, scroll restore, migration of old progress data, mobile layouts,
accessibility, error states and privacy.

## Adding a chapter

1. Drop the raw pages (PNG/JPG/JPEG) into `incoming/`.
2. Convert and file them:

   ```bash
   node scripts/optimize.mjs <series-slug> <chapter-slug>
   # e.g. node scripts/optimize.mjs demo-series chapter-001
   # or:  npm run optimize -- demo-series chapter-001
   ```

   Pages become `public/content/<series>/<chapter>/001.webp, 002.webp, ...`
   (WebP, quality 82, max width 1080, aspect ratio preserved). The originals in
   `incoming/` are deleted only after every conversion succeeded.

3. Preview locally with `npm run dev`. `npm run build` regenerates
   `public/manifest.json` and writes `dist/`.
4. Publish it with `npm run publish-chapter -- <series-slug> <chapter-slug>`
   (see [Despliegue](#despliegue)).

Optional per series: `public/content/<series>/series.json`

```json
{ "title": "Demo Series", "description": "Short blurb.", "status": "ongoing" }
```

## Why the content is not in this repository

The repository is public, the artwork is private. Keeping images out of Git also
keeps clone size, history and diffs tiny, and avoids republishing copyrighted or
personal material. `public/content/` is listed in `.gitignore`; only
`.gitkeep` and a README note are tracked so the folder survives a fresh clone.
The generated `public/manifest.json` is ignored as well.

Deployment uploads the built `dist/` (code + local pages) to Cloudflare Pages.
Nothing about the pages is stored on GitHub.

## Despliegue

The site uses Cloudflare Pages Direct Upload, so **every deploy publishes the
whole `dist/` folder**. Whatever is not in `public/content/` when the build runs
disappears from the live site: keep the local content complete before
publishing. The Pages project name lives only in `scripts/config.mjs`
(`PAGES_PROJECT`), shared by both commands.

```bash
npm run deploy                  # build + checks + confirmation + upload
npm run deploy -- --dry-run     # all checks, prints the command, no prompt, no upload
npm run deploy -- --yes         # skips the confirmation (use with care)
```

`npm run deploy`:

1. stops with a clear message when wrangler has no session
   (`npx wrangler login`), before building anything;
2. runs the strict build (`tsc --noEmit` + `vite build`);
3. verifies `dist/manifest.json`, `dist/_headers` and `dist/robots.txt`, and
   refuses an empty content folder or chapters without pages;
4. prints series / chapters / pages, file count and total `dist/` size, and
   warns above 18,000 files or when a file exceeds 20 MB (Pages limits);
5. with `--dry-run`, prints the exact command, project, branch and directory
   and exits 0 without asking or uploading;
6. otherwise asks `s/N` and runs
   `wrangler pages deploy dist --project-name <project> --branch main`.

Publishing a chapter:

```bash
# 1. raw pages in incoming/, then:
node scripts/optimize.mjs <serie> <capitulo>
# 2. validate + deploy + record the result:
npm run publish-chapter -- <serie> <capitulo>
```

`publish-chapter` refuses to continue when the chapter folder is missing, a page
is not `.webp`, or the numbering has gaps (`001.webp` ... `NNN.webp`). It then
runs the deploy flow and, only after a successful upload, updates the "Project
status" block and commits the README — never pushes. With `--dry-run` it
validates, prints the command and exits 0 without asking, uploading or touching
the README.

Page files are served with a one-year immutable cache, so **never reuse a page
name** for a different image. The optimizer keeps numbering after the existing
pages and refuses to overwrite one.

For private reading, put the Pages site behind **Cloudflare Access** (Zero
Trust): a Direct Upload site is public by default, and `robots.txt` only asks
crawlers to stay away.

## Project status

Updated: 2026-12-05

| Phase | Focus                                              | Status                          |
| ----- | -------------------------------------------------- | ------------------------------- |
| 0     | Planning and decisions                             | Done                            |
| 1     | Scaffold, content pipeline, documentation          | **Done** — 2026-12-04           |
| 2     | Base reader: hash routing, library, series, reader | **Done** — 2026-12-04           |
| 3     | Reading session, settings, shortcuts               | **Done** — 2026-12-04           |
| 4     | Polish: mobile, a11y, errors, performance, privacy | **Done** — 2026-12-05           |
| 5     | Deploy pipeline: checks, confirmation, dry-run     | **Done** — 2026-12-05           |
| 5.1   | Chapter navigation and per-chapter read state      | **Done** — 2026-12-05           |
| 5.2   | Three-level chapter state: unseen, opened, read    | **Done** — 2026-12-05           |
| 6     | To be specified in its own phase brief             | Pending                         |

<!-- published:start -->
- Series published: none yet (a local demo series exists for pipeline testing).
- Chapters published: none yet.
- Last deploy: never.
<!-- published:end -->
