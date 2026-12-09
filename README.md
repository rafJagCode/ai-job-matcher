# AI Job Matcher

A practical job-search assistant and Frontend Developer portfolio project that pairs deterministic job filtering with semantic AI matching.

## Overview

AI Job Matcher consumes normalized job offers matching the `UnifiedOffer` contract (produced by an external job collector covering Just Join IT, The Protocol, and SOLID.Jobs) and evaluates how well each offer fits a candidate's skills and preferences.

## Key Capabilities

- **Offer Browser:** Search, multi-criteria deterministic filtering, sorting, pagination, URL-persisted state, and a detail drawer.
- **Analysis Shortlist & Batch Runner:** Curate a queue of offers (individually or from filtered results across all pages) with pre-run cost/count warnings, configurable concurrency, progress tracking, cancellation, and retries.
- **Semantic AI Scoring:** Generates a `0–100` Match Score with concise reasoning, strengths, skill gaps, and uncertainty notes based on a fixed evaluation system prompt and an editable user prompt.
- **Dual AI Modes:**
  - **Demo Mode:** Uses static synthetic offers and precomputed analysis results with simulated progress (no API key required).
  - **Live / BYOK Mode:** Runs real analyses via OpenRouter using the user's own API key held strictly in memory.
- **Analytics & UX:** Match Score distribution charts, light/dark themes, keyboard navigation, and skeleton/empty/error/partial states.

## Development Approach

During development, the application runs mock-driven on typed TypeScript fixtures and a lightweight local cache behind repository interfaces. Supabase (Postgres) integration is deferred to the final stage.
