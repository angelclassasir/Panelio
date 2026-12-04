# AGENTS.md

Permanent operating rules for every session in this repository. They are not suggestions.

## 1. Work phase by phase

- The project is delivered in numbered phases. Implement only the phase currently
  requested, then stop.
- Never start the next phase without explicit confirmation from the owner.
- Do not invent features, pages or dependencies that the current phase spec does
  not ask for. If something is ambiguous, ask before building it.

## 2. Git

- The default branch is `main`.
- After finishing any task that changed files: check `git status`, stage only the
  files that belong in the repository, and commit with a clear conventional
  message (`feat:`, `fix:`, `docs:`, `chore:`).
- NEVER run `git push`. When commits are ready, say so and let the owner push.

## 3. Pre-commit safety check

Before every commit, run `git diff --cached --name-only` and verify that nothing
from these locations is staged:

- `public/content/` (except `.gitkeep` and `README.md`)
- `incoming/`
- `dist/`
- any `.env` file
- `public/manifest.json`, `node_modules/`, `.wrangler/`

If anything forbidden is staged, unstage it, warn the owner, and fix the
`.gitignore` if the exclusion is missing.

## 4. Chapter completion

- When the owner says a chapter is finished, or when all of its pages are
  optimized and in place, run `npm run build` and then `npm run deploy` to upload
  it, confirm the deploy succeeded, and update the README status.
- Never deploy a partially finished chapter. If it is unclear whether a chapter
  is complete, ask first.

## 5. README status

After each finished phase or deployed chapter, update the "Project status"
section of `README.md` (phases done, series/chapters published, last deploy date)
and commit that change.

## 6. Secrets

- Never print, log, read aloud or commit tokens, credentials, API keys or the
  contents of `.env` files.
- Cloudflare authentication is already handled by `wrangler login` on this
  machine. Do not add credentials to the repository.

## 7. Code standards

- Keep code small and typed. Vanilla TypeScript, plain CSS with CSS variables.
- No external CDNs, web fonts or trackers.
- The site must build to fully static output in `dist/`.
- Only these extra dev dependencies are allowed: `sharp` and `wrangler`.
