# AGENTS.md

Instructions for AI coding agents working on **AI Job Matcher**.

## Workflow Rules

1. **One Task at a Time:** Complete only the currently agreed task, then stop and wait for user approval before starting the next step.
2. **Respect V1 Scope:** Refer to `PROJECT.md`. Do not add user accounts, authentication, multi-profile management, scoring weight editors, or application tracking.
3. **Avoid Overengineering:** Prefer simple, readable solutions over heavy abstractions or unnecessary packages.
4. **English Only:** All code, types, comments, documentation, commit messages, and UI text must be in English.

## Engineering Standards

- **TypeScript Strictness:** `strict: true` is required. Never use explicit `any`.
- **Contract Compatibility:** Keep strict compatibility with the existing `UnifiedOffer` data model. Do not redesign the offer schema.
- **Framework-Agnostic Domain Logic:** Keep filtering, salary normalization, cache key hashing, prompt building, and batch queue logic in pure TypeScript modules independent of React and Next.js.
- **Single Source of Truth:**
  - **URL (`nuqs`):** Filters, search query, sorting, pagination, and active detail drawer ID.
  - **React Context:** BYOK OpenRouter API key only.
  - **Zustand:** Client-only app mode (`demo` | `live`) and analysis queue/runner state.
  - **TanStack Query:** Server-fetched offers, stats, and analysis results.
- **UI Conventions:** Linear/Vercel-inspired minimalist aesthetic using Tailwind CSS and `shadcn/ui`. Ensure keyboard accessibility, responsiveness, and explicit loading/empty/error/partial states.
- **Pointer Cursor:** Use `cursor-pointer` for enabled clickable elements, including buttons, links, select options, and clickable labels. Set it in shared UI components where possible. Keep the text cursor for editable fields and use a non-pointer cursor for disabled controls.

## Security & Data Boundaries

- **BYOK Key Handling:** Store the user's API key exclusively in React Context memory. Pass it only via request headers during active Live analysis requests. Never store it in `localStorage`, `sessionStorage`, databases, or server logs.
- **Demo Isolation:** Demo results must come only from static fixtures and must never be written to or read from the Live analysis cache.
- **DB Decoupling:** Access offers and analysis cache solely through thin repository interfaces so temporary dev storage can be replaced by Supabase in the final phase.

## Verification Before Completion

Before finishing a task, run relevant checks with `pnpm`:

- Type checking (`tsc --noEmit`)
- Linting & formatting (`eslint`, `prettier`)
- Relevant unit/integration/E2E tests (`vitest`, `playwright`)

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
