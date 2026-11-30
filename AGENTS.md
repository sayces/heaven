# AGENTS.md

## Docs

- `README.md` — overview, current prototype, target stack, roadmap.
- `docs/SPEC.md` — target v2 technical specification: public site, admin CMS, Google Docs import, audio transcoding, VPS edge. It describes what will be built, not what exists.
- `docs/PLAN.md` — phased development plan: tasks, acceptance criteria, estimates, dependencies, first two-week sprint.
- `docs/openapi.yaml` — API v2 contract (OpenAPI 3.1); validate with `npx --yes @redocly/cli lint docs/openapi.yaml`. Three warnings are intentional: `localhost` dev server and two `/health/*` routes without a 4xx response.
- `src/**/*.docs.md` — how the current prototype works.

## Run

- `npm start` runs `src/app.ts` through `nodemon` + `tsx` on hardcoded port `5000`; no `.env` loading.
- Quick check: `curl localhost:5000/ping` -> `pong`.
- No build, test, lint, or CI scripts exist yet. Do not invent them; the only verification command is `npx tsc --noEmit`, which passes as of 2026-11-21.
- The commands in `docs/SPEC.md` (`npm test`, `npm run build`, `docker compose up`, etc.) are planned, not implemented.

## Architecture

- Express 5 ESM flow: `src/app.ts` -> `src/router` -> `src/controllers` -> `src/models`. `/ping` is the health route; everything else is under `/api`. This is the prototype only: the target API is versioned as `/api/v1/public/*`, `/api/v1/auth/*`, `/api/v1/admin/*` and is not implemented yet.
- `UserModel` is re-exported from `src/models/index.ts` and operates on a mutable in-memory array seeded in `src/models/user/user.mock.ts`. All data resets on restart; there is no database or persistence.
- `docs/SPEC.md` describes the target services/repositories/config layout; none of it exists yet. Follow the actual `router`/`controller`/`model` structure until an implementation phase changes it.
- `@/*` maps to `src/*` and is resolved by `tsx`; do not run the app with plain `node` or `ts-node`. `tsconfig.json` uses `noEmit`, `allowImportingTsExtensions`, and `erasableSyntaxOnly` (no enums, namespaces, or parameter properties).
- `package-lock.json` is gitignored and currently untracked; leave it out of commits.

## API and data quirks

- User routes are `POST /api/users/create` (not `POST /api/users`), `GET /api/users`, and `GET|PUT|DELETE /api/users/:id`.
- Seed user: `{ id: "1", name: "sasha", password: "1111" }`. Use it for manual curl checks.
- `UserModel.removeById` and `updateById` return `null` for missing IDs, so the controllers' `404` branches work. Creating a duplicate `name` still returns `500` because the model throws. `getById` also returns `null` and produces `404`.
- Model error strings and some comments are Russian; keep them consistent when editing nearby code.
