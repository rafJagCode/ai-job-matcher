# AI Job Matcher V1 Technical Blueprint

## Scope and Architecture

The Next.js App Router serves two routes under shared providers.

| Route       | Responsibilities                                                                                                                       |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `/`         | Browse and filter offers, sort by screening or match score, view global analytics, run decision screening, and open the detail drawer. |
| `/analysis` | Run the shortlist in the background, inspect the active AI configuration, track progress, cancel work, and retry failed offers.        |

Both tables use the shared `TablePagination` component with a default `pageSize = 6`. The workspace uses `ConfirmDialog` to confirm queue clearing. The drawer's **Copy details** action exports offer metadata and the full job description to the clipboard.

V1 excludes offer collection and normalization, authentication, user accounts, multiple candidate profiles, scoring weight editors, and application tracking.

## Core Mechanics

- **Offer data and deterministic filters.** The Supabase and fixture repositories preserve `UnifiedOffer` and identify each offer by `source:externalId`. Pure TypeScript handles filtering, sorting, and salary normalization. Missing attributes remain eligible. Salary comparisons use an approximate monthly PLN baseline, and offers without salary sort last.
- **Decision screening.** `POST /api/decide` sends the decision prompt and offer data to OpenRouter's `POST /api/alpha/decisions` endpoint. Pass or reject results and their probabilities drive the Screening column and global passed count. Demo uses `src/mocks/demo-decisions.ts`.
- **Match analysis.** `POST /api/analyze` combines a fixed evaluation system prompt with the editable `userPrompt`. Zod validates the structured result, which includes a 0–100 match score, reasoning, strengths, gaps, and uncertainties. The shared runner processes queued offers with configurable concurrency and cancellation.
- **Live caches and run history.** Repository adapters store Live results in `analysis_cache` and `decision_cache` when Supabase is configured and use local JSON caches in `.cache/` otherwise. SHA-256 keys bind the relevant offer data, prompts, model, and version. The analysis result retains its per-offer `userPrompt` in the Live cache, so the **Run info** popover and drawer's **Run details** show the original run configuration. Demo analyses come from fixtures and use simulated execution.
- **Model catalog.** `GET /api/models` queries OpenRouter for `supported_parameters=structured_outputs` and `output_modalities=decisions`. The app provides searchable selectors for each catalog and uses bundled defaults if the upstream catalog is unavailable.

Run [supabase/schema.sql](supabase/schema.sql) to set up the Supabase tables. `job-offer-collector` populates `offers`, and the app falls back to fixtures and local JSON caches if Supabase credentials are missing. `GET /api/health` probes Supabase when configured. Client state ownership and BYOK boundaries are defined in [AGENTS.md](AGENTS.md).

## Source Layout

```text
src/
  app/
    page.tsx                 # Offers dashboard
    analysis/page.tsx         # Analysis workspace
    api/                     # offers, models, analyze, decide, cache status, and health routes
  components/
    layout/                  # App header
    providers/               # Shared providers
    shared/                  # TablePagination, ConfirmDialog, and state panels
    ui/                      # shadcn/ui primitives
  features/
    offers/                  # Filters, salary, table, and drawer
    analysis/                # Configuration, runners, state, and workspace
    analytics/               # Global metrics and score distribution
  lib/                       # Shared utilities and pagination defaults
  mocks/                     # Offer, analysis, and screening fixtures
  server/
    ai/                      # OpenRouter calls, prompts, and cache keys
    db/                      # Supabase client and local JSON storage
    repositories/            # Offer and cache interfaces and adapters
    security/rate-limit.ts   # Per-IP rate limiting for API routes
```

## Implementation Phases

| Phase | Deliverable                          | Status   |
| ----- | ------------------------------------ | -------- |
| 1     | Documentation                        | Complete |
| 2     | Project Scaffold                     | Complete |
| 3     | Models & Mocks                       | Complete |
| 4     | Mock-Driven UI Shell                 | Complete |
| 5     | Interfaces & Signatures              | Complete |
| 6     | Core Tests                           | Complete |
| 7     | Incremental Feature Implementation   | Complete |
| 8     | Supabase Integration & Final Release | Complete |
