# AI Job Matcher — Technical Specification (V1)

## 1. V1 Scope

**Included:**

- Offer list with search, deterministic filtering, sorting, and pagination (state synced to URL).
- Offer detail drawer with full description, requirements, and AI match breakdown.
- Analysis shortlist/queue: add individual offers or all filtered offers across pages, review uncached count & warning, configure concurrency/batch size, run, cancel, and retry failed items.
- AI semantic evaluation producing structured JSON (`matchScore` 0–100, `reasoning`, `strengths`, `gaps`, `uncertainties`).
- Fixed system prompt + editable user prompt textarea (session memory) + curated selector of 2–3 OpenRouter models supporting Structured Outputs.
- Server-side analysis caching keyed by deterministic SHA-256 hash.
- Demo mode (synthetic offers + precomputed results) and Live/BYOK mode.
- Basic Match Score analytics, light/dark themes, and accessible responsive UI.

**Excluded:**

- Offer scraping/normalization, user accounts/auth, saved candidate profiles, custom scoring weight editors, and job application tracking.

## 2. Data Model & Storage Strategy

- **Offer Contract:** Strictly preserves `UnifiedOffer` (`source` + `externalId` as composite key).
- **Development Phase:**
  - `OfferRepository` reads realistic `UnifiedOffer[]` fixtures from TypeScript files (`src/mocks/`).
  - `AnalysisCacheRepository` reads/writes Live results to a local gitignored JSON file (e.g., `.cache/analysis-cache.json`).
  - Demo mode reads precomputed fixtures directly from TypeScript files and never touches `AnalysisCacheRepository`.
- **Final Stage:** Swap repository adapters to **Supabase (Postgres)** without changing domain logic or UI.

## 3. Core Mechanics

### Deterministic Filtering & Salary Normalization

- Executed in pure TypeScript over loaded `UnifiedOffer` records (ensuring type safety and avoiding complex JSON queries).
- Missing or ambiguous attributes are treated as `unknown` and are not auto-excluded by filters.
- **Salary heuristic (filtering & sorting only):** Normalizes offer salaries to an approximate monthly PLN baseline using static FX rates, standard periods (`168h/mo`, `21d/mo`, `12mo/yr`), and a simple `NET/GROSS` approximation factor. Offers without salary remain visible when filtering and always sort last.
- Deterministic filters do not affect AI Match Score weights.

### AI Analysis, Queue & Caching

- **Prompts:** Fixed system prompt defines evaluation rules (skill match, transferability, seniority alignment, project context, gaps, missing-info uncertainty) and score meaning (criteria fit, not hiring probability). User prompt textarea holds candidate bio/preferences.
- **OpenRouter Integration:** Thin `fetch` wrapper requesting Structured Outputs (`json_schema`), validated at runtime with **Zod**. Curated list of 2–3 verified models.
- **Execution Queue:** Client-managed queue calls `POST /api/analyze` per offer with configurable concurrency, `AbortController` cancellation, rate-limit (`429`) handling, and per-item retry.
- **Cache Key:** Deterministic SHA-256 over a canonical payload containing only: LLM-relevant offer fields (excluding metadata like `scrapedAt`/`url`), system prompt, user prompt, model ID, and response schema version.

## 4. Tech Stack

- **Framework & Language:** Next.js (App Router), React, TypeScript (`strict: true`).
- **UI & Styling:** Tailwind CSS, `shadcn/ui`, Lucide React, `next-themes`, Recharts, Sonner.
- **Table & State:** TanStack Table, `nuqs` (URL state), TanStack Query (server data), Zustand (app mode & analysis queue), React Context (BYOK API key).
- **Validation & AI:** Zod, OpenRouter REST API.
- **Tooling & Testing:** pnpm, ESLint, Prettier, Vitest + React Testing Library, Playwright, GitHub Actions.
- **Target Database (Final Stage):** Supabase.

## 5. Folder Structure (Feature-Based)

```text
src/
  app/                 # Next.js routes, layouts, and API route handlers
  features/
    offers/            # Table, filters, sorting, salary normalization, detail drawer
    analysis/          # Queue, shortlist, prompt/model controls, OpenRouter client, hashing
    analytics/         # Summary cards and Recharts visualizations
    demo/              # Mode switcher and simulated Demo runner
  shared/              # Reusable UI primitives, hooks, lib utilities, and Zod/TS types
  repositories/        # Thin OfferRepository & AnalysisCacheRepository interfaces + adapters
  mocks/               # UnifiedOffer fixtures and precomputed Demo analysis fixtures
tests/                 # Integration and Playwright E2E tests
```

## 6. Implementation Phases

1. Documentation: Finalize README.md, AGENTS.md, and PROJECT.md.
2. Project Scaffold: Create folder structure and empty placeholder files.
3. Models & Mocks: Define UnifiedOffer / analysis Zod schemas and realistic TypeScript mocks.
4. UI Shell (Mock-Driven): Build layout, table, filters, drawer, charts, and theme toggle with minimal logic.
5. Interfaces & Signatures: Define repository, domain function, and API route signatures/types.
6. Core Tests: Write key unit and component tests (filtering, salary normalization, hashing, queue).
7. Incremental Feature Implementation: Implement filtering, Demo mode, Live BYOK queue, and local caching in small tasks.
8. Final Integration & Release: Connect Supabase repositories, run full E2E checks, and prepare deployment.
