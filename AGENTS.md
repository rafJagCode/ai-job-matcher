# AGENTS.md

## Workflow

- Complete one agreed task at a time and wait for approval before starting the next.
- Follow the V1 scope in the repository root [PROJECT.md](PROJECT.md). Prefer simple, readable implementations.
- Use English for code, comments, documentation, commit messages, and UI text.

## Engineering Standards

- Keep TypeScript strict, avoid explicit `any`, and preserve the `UnifiedOffer` contract.
- Keep filtering, salary normalization, cache hashing, prompt building, and batch queue logic independent of React and Next.js.
- Access offers and Live caches through repository interfaces.
- Use Tailwind CSS and `shadcn/ui` for a responsive, keyboard-accessible UI with explicit loading, empty, error, and partial states.
- Set `cursor-pointer` on enabled clickable controls in shared components where possible. Preserve the text cursor for editable fields and a non-pointer cursor for disabled controls.

## Single Source of Truth

- **URL (`nuqs`)** holds search, deterministic filters, `queueFilter`, `decisionFilter`, sort fields such as `screeningScore` and `matchScore`, pagination, and the drawer's `?offer=` key.
- **React Context** holds the in-memory BYOK key in `ApiKeyContext` and the shared background runner in `AnalysisRunnerContext` across `/` and `/analysis`. Send the key only in active Live execution request headers and keep it out of storage and logs.
- **Zustand (`useAnalysisStore`)** holds `mode`, `modelId`, `decisionModelId`, `userPrompt`, `decisionPrompt`, queue state, and separate Demo and Live analysis and decision maps. Persist only `queuedKeys` in the store's `localStorage` entry. Keep API keys and scores out of `localStorage`.
- **TanStack Query** manages server data from `/api/offers` and `/api/models`.

Demo uses static fixtures and stays isolated from the Live caches.

## Verification

Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, and relevant Vitest or Playwright tests before handing off.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
