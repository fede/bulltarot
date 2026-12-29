# BullTarot

[<img src="https://bulltarot.com/cards/0.webp">](https://bulltarot.com/)

[BullTarot.com](https://bulltarot.com) is a React Router web app for guided tarot readings.

Start with one card or a past, present and future reading. Custom reading
lets you choose a spread, focus area and deck. Reveal cards individually or all at once.

## But Why?

This was just done for fun to test a fully AI developed web including the art and the research of each of the cards. It is meant to have a little bit of fun and not take any of this seriously.

## What this project does

- D3-generated celestial dial, star field and animated card table
- WebGL mist with a static background fallback, reduced motion support and a pause control
- Supports 5 spread types:
  - 1-card reading
  - 3-card Past / Present / Future
  - 5-card Decision spread
  - 7-card Horseshoe
  - 10-card Celtic Cross
- Focus modes for interpretation:
  - general
  - love
  - career
- Deck scope options:
  - Major Arcana only (22 cards)
  - Full deck (78 cards)
- Randomized draw + random orientation (upright/reversed)
- Position-aware, focus-aware meaning resolution per drawn card
- Weekly meanings prefetched for each dealt card
- Asset fallback handling if a card image is missing

## Tech stack

- React 19
- React Router 7
- TypeScript
- Tailwind CSS 4
- Vite
- Vitest + Testing Library

## Weekly readings

Copy `.env.example` to `.env` and set `OPENAI_API_KEY` on the server.
`OPENAI_MODEL` must support structured outputs. For `npm run start` outside
Docker, export the variables in the server environment.

Dealing a spread checks SQLite in parallel for each face-down card using
the card ID and current Monday's UTC date. The first miss generates all six
focus/orientation combinations in one OpenAI request. Concurrent draws
share the request within the server process. Direct card links use cached
content without triggering generation. Missing credentials or failures
use the built-in meanings without caching them, so later draws can retry.

The server calculates the week's tropical planetary signs, retrogrades,
close aspects, Moon phases and eclipses with Astronomy Engine. It derives
the Chinese zodiac year from the lunar calendar. The prompt ties each
reading to the current week's events without needing a birth chart.

Use the Node server for weekly readings. GitHub Pages only serves static assets
and cannot run the API or persist the database.

## Local development

Use Node.js 24. SQLite defaults to `./bulltarot.sqlite` (override with `SQLITE_PATH`).

Install dependencies:

```bash
npm install
```

Start the app in development mode:

```bash
npm run dev
```

## Scripts

```bash
npm run dev        # Start dev server
npm run build      # Production build
npm run start      # Serve production build
npm run test       # Run tests once
npm run test:watch # Watch mode tests
npm run test:ui    # Vitest UI
npm run typecheck  # Generate route types + TypeScript check
```

## Production

Build:

```bash
npm run build
```

Run:

```bash
npm run start
```

## VPS deployment (Kamal)

`.github/workflows/deploy.yml` tests the app, pushes `ghcr.io/fede/bulltarot`
and deploys to the shared VPS using Kamal 2.12 and HTTPS on `bulltarot.com`.
The `bulltarot-data` Docker volume persists `/data/bulltarot.sqlite` across releases.
The app initializes SQLite itself on the VPS. `/readyz` checks SQLite without calling OpenAI.

1. Configure the GitHub `production` environment with variables `VPS_HOST`,
   `VPS_SSH_USER`, `VPS_KNOWN_HOSTS` (same as the other VPS projects) and
   optionally `OPENAI_MODEL`. Add secrets `VPS_SSH_PRIVATE_KEY` and `OPENAI_API_KEY`.
   GHCR uses the workflow's `GITHUB_TOKEN`.
2. Point `bulltarot.com` at the VPS instead of GitHub Pages. Ensure HTTP and
   HTTPS reach Kamal Proxy for certificate issuance.
3. For initial setup, run **Actions → Deploy production → Run workflow** on
   `main` with **First deployment** checked. Pushes to `main` run `kamal deploy`.
4. Verify `https://bulltarot.com/readyz` returns `ok`, then disable the old
   GitHub Pages site in repository settings.

## Docker

Build and run with Docker:

```bash
docker compose up --build -d
```

Open http://localhost:3000. The `sqlite` container initializes WAL mode
and exits successfully. SQLite is embedded, so the app opens the same file
directly on the persistent `readings` volume. Inspect the cache with:

```bash
docker compose run --rm sqlite 'SELECT card_id, week_start FROM weekly_cards;'
```

## Notes

- Card data integrity is validated before a reading starts.
- The app expects card front images in public/cards and uses /cards/back.webp for the card back.

---

Made with ❤️ by [Fede](https://fdrc.sh).
