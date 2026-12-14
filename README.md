# AI Job Matcher

AI Job Matcher combines deterministic job filtering with AI screening and match assessments for normalized job offers.

## Features

- **Offers (`/`)** provides URL-backed search, filters, sorting, and pagination alongside global AI analytics and OpenRouter Decision screening. The detail drawer shows the match assessment and copies the full offer description and key details to the clipboard.
- **Analysis (`/analysis`)** runs shortlisted offers in the background across both routes. It shows the active AI configuration, batch progress, per-offer run info, and a paginated queue with confirmation dialogs for clearing offers.
- **AI configuration** includes separate editable analysis and screening prompts. The searchable model selectors use the dynamic OpenRouter catalog at `/api/models` for `structured_outputs` analysis models and `output_modalities=decisions` screening models.
- **Demo Mode** uses built-in fixtures. **Live (BYOK)** uses your OpenRouter API key, held only in memory and sent via request headers for Live runs.

## Screenshots

### Offers dashboard

![Dark-mode Offers dashboard with global analytics, decision screening, and match scores](docs/screenshots/offers-dashboard.png)

### Analysis workspace

![Analysis workspace with active AI configuration, completed match scores, and batch progress](docs/screenshots/analysis-workspace.png)

### Offer drawer

![Open offer drawer with Copy details, a match assessment, and Run details](docs/screenshots/offer-drawer.png)

### Mobile offers

![Mobile offers view with aligned mode and navigation tabs and stacked offer cards](docs/screenshots/mobile-offers.png)

## Getting Started

```bash
pnpm install
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Demo Mode is ready on first launch.

```bash
pnpm test
pnpm test:e2e
```

## Supabase & Deployment

1. Run [supabase/schema.sql](supabase/schema.sql) in the Supabase SQL Editor. The separate `job-offer-collector` project populates `offers`. AI Job Matcher reads `offers` and manages `analysis_cache` and `decision_cache`.
2. Set `SUPABASE_URL` to the project URL and `SUPABASE_SERVICE_ROLE_KEY` to the service role key in your deployment's server environment. For local setup, copy [.env.example](.env.example) to `.env.local` and fill in both values. If either variable is missing, the app automatically uses mock offers and local JSON caches in `.cache/`.
3. Optionally set `OWNER_KEY_HASH` to the SHA-256 hex digest of the owner's trimmed OpenRouter API key so the owner's Live cache entries stay pinned during pruning. With `OPENROUTER_API_KEY` set in your local shell, generate the hash with Node.js and add only the hash to the deployment environment.

   ```bash
   node -e "console.log(require('node:crypto').createHash('sha256').update(process.env.OPENROUTER_API_KEY.trim()).digest('hex'))"
   ```

After deploying, check `GET /api/health`. It reports whether Supabase is configured and returns HTTP `503` if the database probe fails.

To help keep a Supabase Free Tier project active, add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as GitHub Actions repository secrets. The [keep-alive workflow](.github/workflows/supabase-keepalive.yml) sends a lightweight `HEAD` request every four days on the UTC calendar and supports manual runs. It skips the request if either secret is missing.

See [PROJECT.md](PROJECT.md) for the technical blueprint and release status.
