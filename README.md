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

See [PROJECT.md](PROJECT.md) for the technical blueprint and release status.
