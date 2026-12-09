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

## Security & Data Boundaries

- **BYOK Key Handling:** Store the user's API key exclusively in React Context memory. Pass it only via request headers during active Live analysis requests. Never store it in `localStorage`, `sessionStorage`, databases, or server logs.
- **Demo Isolation:** Demo results must come only from static fixtures and must never be written to or read from the Live analysis cache.
- **DB Decoupling:** Access offers and analysis cache solely through thin repository interfaces so temporary dev storage can be replaced by Supabase in the final phase.

## Verification Before Completion

Before finishing a task, run relevant checks with `pnpm`:

- Type checking (`tsc --noEmit`)
- Linting & formatting (`eslint`, `prettier`)
- Relevant unit/integration/E2E tests (`vitest`, `playwright`)
