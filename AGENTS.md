# rpg-map-editor

TanStack Start (Vite/Nitro) RPG map editor with tRPC, Better Auth, Drizzle/PostgreSQL, and TanStack Query DB collections. See `README.md` for setup and architecture.

## ocli and the OpenAPI surface

`ocli` is a CLI that consumes the app's OpenAPI spec to generate runnable commands. The spec and the REST surface exist for it:

- `src/trpc/openapi.ts` builds an **OpenAPI 3 spec** (`buildOpenApiDocument`) from a **patched copy** of `appRouter` (`openApiRouter`). The real router is never modified: every production procedure keeps its original `_def`.
- `src/routes/api/$.ts` is the REST catch-all: `/api/<trpc-path>` is served by that copy through `trpc-to-openapi`.
- `src/routes/api/trpc/openapi.json.ts` and `src/routes/api/auth/openapi.json.ts` serve the app and Better Auth specs; `src/routes/api/docs.ts` is the Scalar page. In dev the spec endpoints skip the session check so ocli can fetch them; in prod they require a session.
- Procedures are annotated with `.meta({ openapi: { tags, method, path } })` in the router files. Subscriptions are deliberately not annotated.
- The spec lists procedures it cannot express (bare scalar/union inputs) under `x-excluded-routes`.

Keep this contract intact when adding or changing procedures:

- Annotate new procedures with `meta.openapi` (pick a stable path; it is part of the ocli surface).
- tRPC v11 leaves `_def.output` unset unless `.output()` is called; `withVoidOutput` in `openapi.ts` substitutes `z.void()` for untyped procedures. Do not start adding `.output()` calls to production procedures to "fix" the spec.
- `peelUnreadable` strips wrappers the spec generator cannot read (`catch`, `nonoptional`, `default`, `coerce`). Extend it there if a new Zod wrapper breaks spec generation, not in the routers.
- Never mutate procedure `_def` objects in place — tRPC shares them across calls. Always build a new `_def`.

## API keys (development only)

- The `@better-auth/api-key` plugin is registered in `src/auth.ts` **only when `import.meta.env.DEV`** is true. It must stay out of production builds; the Settings "API keys" section (amber _dev only_ badge) is gated on the same flag.
- Keys are read from `Authorization: Bearer <key>` or `x-api-key` via `customAPIKeyGetter` in `src/auth.ts`; `enableSessionForAPIKeys` turns a valid key into the owner's session.
- The Drizzle table `apikey` in `src/db/schemas/auth/index.ts` is managed by the plugin. Its **export name and property names must match the plugin's expected schema** (check `@better-auth/api-key`'s `apiKeySchema` when its version changes), because the Better Auth schema check and the drizzle adapter resolve it by those names.
- The local dev database has no drizzle migration journal; `bun db:migrate` fails there. Apply generated migrations manually (see `docs/realtime-validation.md` for the pattern) or use `bun db:push`. Fresh databases get everything from `bun db:migrate`.

## Useful commands

- `make start-dev` — start Postgres + RustFS, run migrations and demo seeding.
- `bun dev` — dev server on port 3000. The process is `bun dev`, not `vite`; kill it with `lsof -ti :3000 | xargs kill`, not `pkill -f vite`.
- `bun check:type` / `bun lint` / `bun format` — tsc, oxlint, oxfmt.
- `bun db:generate` / `bun db:migrate` / `bun db:push` — Drizzle.
- `bun i18n:generate` — Lingui extract. **It uses `--overwrite` and wipes existing `msgstr` translations in `src/locales/*.po`**; apply new translations after running it, never before.

## Landmines

- Direct `bun -e` execution of code that imports the lingui chain fails on `babel-plugin-macros` handling of `.po` files; verify runtime behavior through the Vite dev server.
- The tRPC WebSocket transport (`/api/trpc/ws`) resolves sessions through the same `auth.api.getSession({ headers })` call, so API keys resolve there too; but browsers cannot send custom headers on a WebSocket handshake, so in practice the WebSocket stays cookie-session-only. ocli calls the HTTP tRPC routes, which fully accept keys.
- `BETTER_AUTH_SECRET` must be 32+ characters (Better Auth warns otherwise).
