# Project Rules

## General Conduct — Applies Every Conversation

**MANDATORY:** These rules are always active, no exceptions.

1. **Read before write.** Always read existing files before modifying them. Do not re-read unless the file has changed since the last read.
2. **Reason tightly, conclude briefly.** Work through logic carefully internally; surface only the conclusion.
3. **No filler.** No flattering openers ("Great question!") and no hollow closers ("Let me know if you need anything!").
4. **No emoji, no long dashes.** Plain text only.
5. **Never guess.** Do not assume API signatures, versions, flags, commit SHAs, or package names. Verify by reading source code or documentation before asserting.

# CLAUDE.md

Project instructions for Claude Code when working in this repository.

## Language

- Respond to the repository owner in Vietnamese unless they ask otherwise.
- Keep implementation notes direct and concrete; include commands and paths when useful.

## Repository Context

- This is the Hastore admin/order platform monorepo.
- Use Node.js >= 20.11 and pnpm. The root `package.json` declares `pnpm@11.1.1`.
- Workspaces are defined in `pnpm-workspace.yaml`: `apps/*` and `packages/*`.
- Turbo coordinates root `build`, `dev`, `typecheck`, `preview`, and `analyze` tasks.
- Do not edit generated output in `dist/`, `.turbo/`, `node_modules/`, or log files unless the task explicitly requires it.

## Applications

- `apps/api`: Fastify + TypeScript ESM backend with Prisma/PostgreSQL, JWT auth, WooCommerce sync/webhooks, Shopee integration, and SSE order events.
- `apps/admin-shell`: React 19 + Vite + Ant Design admin host shell. Owns auth, session, main layout, routing, and consumes the orders remote via Module Federation.
- `apps/mfe-orders`: React 19 + Vite + Ant Design Module Federation remote exposing `./OrdersApp`. Owns overview, orders, products, reports, flash sales, Shopee, and TikTok calculator views.

## Common Commands

- Install dependencies: `pnpm install`
- Run API only: `pnpm dev:api`
- Run admin shell only: `pnpm dev:admin`
- Run orders remote dev server only: `pnpm dev:orders`
- Build orders remote: `pnpm build:orders`
- Preview orders remote entry: `pnpm preview:orders`
- Run full local stack: `pnpm dev:full`
- Build all workspaces: `pnpm build`
- Typecheck all workspaces: `pnpm typecheck`
- Lint all apps: `pnpm lint` (auto-fix: `pnpm lint:fix`)
- Format check: `pnpm format:check` (write: `pnpm format`)
- Prisma generate: `pnpm prisma:generate`
- Prisma migrate dev: `pnpm prisma:migrate`
- Seed admin account: `pnpm seed:admin`
- Local PostgreSQL: `docker compose up -d postgres`
- Bundle analysis: `pnpm analyze:admin` or `pnpm analyze:orders`

## Local Runtime

- API runs on `http://localhost:4000`.
- Admin shell runs on `http://localhost:5173`.
- Orders remote dev runs on `http://localhost:5174`.
- Orders remote preview entry is `http://localhost:4174/assets/remoteEntry.js`.
- For Module Federation development, build and preview the remote before loading it in the host, or run `pnpm dev:full`.

## Environment

- Copy env examples before running locally:
  - `apps/api/.env.example` -> `apps/api/.env`
  - `apps/admin-shell/.env.example` -> `apps/admin-shell/.env`
  - `apps/mfe-orders/.env.example` -> `apps/mfe-orders/.env` when needed
- API env includes `DATABASE_URL`, WooCommerce credentials, JWT settings, reset-token behavior, admin seed values, and optional Shopee partner settings.
- Frontend env uses `VITE_API_BASE_URL`; the admin shell also uses `MFE_ORDERS_URL`.
- Never commit real secrets or production credentials.

## API Notes

- API entry files are `apps/api/src/index.ts` and `apps/api/src/server.ts`.
- Env parsing lives in `apps/api/src/config/env.ts`.
- Prisma client access lives in `apps/api/src/database/prisma.ts`.
- Feature code is under `apps/api/src/modules/<feature>`.
- Prefer route/service/repository separation where the existing module already uses it.
- Main endpoints include:
  - `GET /health`
  - `POST /api/auth/login`
  - `GET /api/auth/me`
  - `POST /api/auth/logout`
  - `POST /api/auth/forgot-password`
  - `POST /api/auth/reset-password`
  - `POST /api/orders/sync`
  - `GET /api/orders`
  - `GET /api/orders/:wooOrderId`
  - `POST /api/orders/stream-token`
  - `GET /api/orders/stream?token=<token>`
  - `POST /api/webhooks/order`

## Frontend Notes

- Use TypeScript React and existing Ant Design patterns.
- Prefer Ant Design components and `@ant-design/icons` over custom controls when available.
- Keep shell-level concerns in `apps/admin-shell`: auth, session, layout, navigation, remote loading.
- Keep order/product/channel screens in `apps/mfe-orders`.
- If the Module Federation exposed module or remote name changes, update both Vite configs and `apps/admin-shell/src/remotes.d.ts`.
- Session data is stored in `localStorage` with a JWT access token; protected API calls need `Authorization: Bearer <token>`.

## Validation

- There is no dedicated test script currently.
- Run `pnpm lint` for frontend/API changes and keep it at 0 errors. ESLint flat config lives in root `eslint.config.mjs`. The rules `react-hooks/exhaustive-deps` and `react-hooks/set-state-in-effect` are temporarily `warn` until the manual data-fetching pattern is refactored into a shared API client/data hooks.
- For API changes, run `pnpm --filter @hastore/api run typecheck`.
- For admin shell changes, run `pnpm --filter @hastore/admin-shell run typecheck`.
- For orders remote changes, run `pnpm --filter @hastore/mfe-orders run typecheck`.
- For cross-app changes, run `pnpm typecheck` and then `pnpm build`.
- For Prisma schema changes, run `pnpm prisma:generate` and `pnpm prisma:migrate` as appropriate.
- For federation or deployment-sensitive frontend changes, also verify `pnpm build:orders`, `pnpm preview:orders`, and `pnpm dev:admin` or `pnpm dev:full`.

## Change Guidelines

- Prefer pnpm commands even if older docs mention npm.
- Keep edits scoped to the relevant app/module.
- Preserve existing file organization and naming style.
- Add shared packages only when there is real cross-workspace reuse.
- Prefer typed DTOs/interfaces over `any`.
- Avoid changing lock files unless dependencies change.
- Do not rewrite unrelated README text, env files, build output, or logs during feature work.
