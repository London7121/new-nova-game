# AFTERWORLD / NOVA

A persistent, asynchronous civilization sandbox for Telegram (Mini App + bot).
Players share one world, NOVA. The full design lives in
[docs/AFTERWORLD_GDD_v1.0.md](docs/AFTERWORLD_GDD_v1.0.md).

> **O‘zbekcha qo‘llanma:** yangi kompyuterda ishga tushirish, kalitlar qayerdaligi,
> bazani ko‘rish va tekshirish — [docs/QOLLANMA.md](docs/QOLLANMA.md).

## Repository layout

```text
apps/
  api/              NestJS 12 modular monolith (REST /api/v1, Prisma, Redis)
  bot/              grammY bot: /start, deep links, notifications. No game logic
  web/              React 19 + Vite 8 Telegram Mini App. No game logic
packages/
  shared/           Zod schemas, API envelopes, error codes, constants
  game-engine/      pure deterministic rules (battle, XP, permissions)
  economy/          pure resource and production rules (integer math)
  world-generator/  deterministic procedural region generator
infrastructure/     Dockerfiles, nginx, scripts
docs/               GDD, API, database, economy, world generation, decisions
```

`packages/*` never import NestJS, Prisma, React or grammY, so the same rules run
on the server and in tests.

## Requirements

- Node.js 24 LTS (`nvm use` reads `.nvmrc`)
- pnpm 12 via Corepack (`corepack enable`)
- Docker with Compose v2 (Docker Desktop, OrbStack or Colima)

## Getting started

```bash
nvm use
corepack enable
pnpm install
cp .env.example .env          # then edit secrets
pnpm infra:up                 # PostgreSQL 17 + Redis 8
pnpm --filter @afterworld/api run db:deploy   # apply migrations
pnpm dev                      # api :3000, web :5173, bot (needs a token)
```

- API health: <http://localhost:3000/api/v1/health>
- API docs (non-production only): <http://localhost:3000/api/docs>
- Mini App: <http://localhost:5173>

### Telegram bot

1. Create a bot with [@BotFather](https://t.me/BotFather) and put the token in
   `TELEGRAM_BOT_TOKEN` in your local `.env`. The API uses it too, server-side
   only, to verify Mini App logins. Set `AUTH_JWT_SECRET` to 32+ random
   characters (`openssl rand -base64 48`).
2. Telegram opens Mini Apps over HTTPS only. For local testing, expose the web dev
   server through an HTTPS tunnel, for example
   `cloudflared tunnel --url http://localhost:5173`, set `WEB_APP_URL` to the
   tunnel URL and restart the bot. The dev server proxies `/api` to the API, so
   one tunnel serves both. Opening the Mini App from the bot's menu button or
   `/start` then logs you in with your Telegram account.
3. Locally the bot uses long polling. In production, set `TELEGRAM_WEBHOOK_URL`
   and `TELEGRAM_WEBHOOK_SECRET`; the bot then serves `POST /telegram/webhook`
   and checks the secret token header.

The bot refuses to start, with a readable message, when its configuration is
invalid. The other apps keep running.

## Commands

| Command                           | What it does                                      |
| --------------------------------- | ------------------------------------------------- |
| `pnpm dev`                        | Builds packages, then runs all apps in watch mode |
| `pnpm build`                      | Builds every package and app                      |
| `pnpm lint`                       | ESLint (type-aware) across the monorepo           |
| `pnpm format`                     | Prettier write                                    |
| `pnpm typecheck`                  | `tsc --noEmit` in every package                   |
| `pnpm test`                       | Vitest in every package                           |
| `pnpm test:integration`           | API tests against the real PostgreSQL and Redis   |
| `pnpm db:migrate`                 | Creates and applies a Prisma migration (dev)      |
| `pnpm infra:up`/`:down`           | Starts or stops PostgreSQL and Redis              |
| `infrastructure/scripts/check.sh` | Runs the same checks as CI                        |

Full stack in containers: `docker compose --profile app up --build`. The Mini
App is then served by nginx on <http://localhost:8080>, which proxies `/api` to
the API container.

## Engineering rules

These come from GDD §22 and apply everywhere:

- The server is authoritative. Clients never compute balances, battle outcomes
  or map state.
- Critical writes run inside database transactions and require an
  `Idempotency-Key`.
- The resource ledger and World Memory are append-only.
- Resource quantities are integers, never floating point.
- TypeScript runs in strict mode with no `any`, and every runtime input is
  validated with Zod.
- Tests are written alongside each feature.
- No blockchain, no cash-out, no pay-to-win, no parallel worlds.
- Update `docs/` whenever a contract or rule changes.
