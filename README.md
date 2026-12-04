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
│   ├── progress.ts             per-series progress and resume request
│   ├── settings.ts             column width + theme, applied as CSS vars
│   ├── util.ts                 clamp and throttle
│   ├── reader/
│   │   └── session.ts          infinite scroll, URL sync, progress, shortcuts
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
│   ├── build-manifest.mjs      scans content/, writes public/manifest.json
│   └── optimize.mjs            incoming/ -> WebP pages in public/content/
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

- **Continuous scroll.** When the end of a chapter gets within 1500 px, the next
  chapter is appended with a visible `Capítulo N` divider. Only one chapter is
  added at a time and never twice; the last chapter ends with
  "Has llegado al último capítulo" and a link back to the series.
- **URL follows the reading.** The hash is updated with `history.replaceState`,
  so it never adds history entries or triggers a re-render. Reloading reopens
  the chapter in the URL.
- **Progress.** Chapter, page index and offset are saved per series with a
  throttle. The series page then shows a `Continuar` card and marks chapters as
  `Leído` / `En curso`.
- **Settings.** The `Aa` panel in the reader bar changes the column width
  (600 / 800 / 1000 px) and the theme (dark / light / system). Both apply
  instantly through CSS variables.
- **Shortcuts.** `J` / `K` or arrows scroll, `Space` advances a screen,
  `Shift + Space` goes back, `N` / `P` jump chapters, `Esc` returns to the
  series and `?` shows the help. Shortcuts are ignored while typing in an input.
- **Tap to hide.** Tapping the page toggles the reader bar (disabled in the
  `Aa` panel if you prefer it always visible).
- **Long chapters.** Chapters that scroll far above the reader are emptied into
  a spacer with their exact height and rebuilt when you come back, so a 100+
  page series keeps the DOM small without moving the scroll position.
- **Failures stay local.** A broken page is retried twice and then replaced by a
  placeholder of the same height with a `Reintentar` button. A next chapter that
  cannot be appended shows a retry notice without touching the current one.

Storage is isolated behind `src/storage.ts` (`get` / `set` / `remove`). Swapping
it for another backend (IndexedDB, remote sync, ...) only touches that file. Data
lives under the `panelio:` prefix in `localStorage`; when storage is blocked or
full the app keeps working in memory and shows a single discreet notice.

## Accessibility

- Native `<dialog>` panels (focus trapped and returned on close), `aria-label`
  on every icon button and a visible `:focus-visible` ring.
- Pages are announced as "Página N de Capítulo M, Serie"; chapter changes are
  announced through a polite `aria-live` region.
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
headless Chrome against `npm run preview` and cover the reader, mobile layouts,
accessibility, error states and the DOM limit.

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

## Project status

Updated: 2026-12-05

| Phase | Focus                                              | Status                          |
| ----- | -------------------------------------------------- | ------------------------------- |
| 0     | Planning and decisions                             | Done                            |
| 1     | Scaffold, content pipeline, documentation          | **Done** — 2026-12-04           |
| 2     | Base reader: hash routing, library, series, reader | **Done** — 2026-12-04           |
| 3     | Continuous reading, progress, settings, shortcuts  | **Done** — 2026-12-04           |
| 4     | Polish: mobile, a11y, errors, performance, privacy | **Done** — 2026-12-05           |
| 5     | To be specified in its own phase brief             | Pending                         |
| 6     | To be specified in its own phase brief             | Pending                         |

- Series published: none yet (a local demo series exists for pipeline testing).
- Chapters published: none yet.
- Last deploy: never.
