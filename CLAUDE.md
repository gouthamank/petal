# Petal

A Discord-like chat and calling app for learning WebRTC hands-on. Accounts, servers with text and voice channels, direct messages, threads, presence, and voice/video/screen share through a mediasoup SFU whose primitives stay visible in the code (Device, transports, producers, consumers) plus a live WebRTC inspector. Runs in the browser and as an Electron desktop app (macOS, Windows) from one shared renderer.

## Layout

```
apps/
  server/     Fastify REST + Socket.io realtime/signaling + mediasoup workers, Drizzle/Postgres
  web/        Vite entry that mounts packages/app with the web Platform
  desktop/    electron-vite: main (protocol, tray, picker, updater), preload bridge, renderer
packages/
  protocol/   Zod schemas shared by both sides: REST DTOs, socket events, acks, permissions
  strings/    Every interface string (app, ui, desktop menus, emails) in natural case
  app/        The React app: routes, features, realtime, voice engine
  ui/         TUI design system: tokens.css, bracketed buttons, boxes, dialogs, menus
  config/     Shared tsconfig, ESLint, path aliases
infra/        docker-compose.dev.yml (postgres, mailpit), docker-compose.prod.yml, Caddyfile
```

## Commands

```bash
pnpm infra:up                         # postgres + mailpit (http://localhost:8025)
pnpm infra:reset                      # stop them and delete the dev database
pnpm dev                              # server :3000 + web :5173
pnpm dev:desktop                      # Electron (renderer on :5174)
pnpm turbo lint typecheck test        # what CI runs, plus format:check and build
pnpm clean                            # remove build output and caches (not node_modules, .env or data)
pnpm --filter @petal/server db:generate --name <change>   # new migration after editing schema.ts
```

Run Prettier from the repo root: `.prettierignore` (which excludes the built RNNoise worklet source) is only picked up there.

Server tests need Postgres running (`pnpm infra:up`); they recreate a `petal_test` database. Migrations run at server start.

## Architecture

Contract, rooms, channels, voice, presence, platform adapter, storage and protocol versioning: see [ARCHITECTURE.md](ARCHITECTURE.md).

## Conventions

- Imports across folders use package aliases: `#app/…`, `#server/…`, `#server-test/…`, `#desktop/…` (package.json `imports` + base tsconfig `paths`). ESLint rejects `../` imports.
- Prettier: 4-space indent (2 for YAML). Run `pnpm format`.
- Interface text comes from `@petal/strings`, written in natural case; `petal/no-ui-literals` rejects text typed into components. The tui style lowercases with CSS, so anything showing user content (names, messages, channel and server names, topics, file names) needs `petal-content` or `<Content>` from `#app/lib/rich`; use `rich()`/`named()` for templates that embed it.
- Phone and touch layouts key off `PHONE` and `NO_KEYS` in `#app/lib/media`. Key hints go through `Kbd` / `CloseKey` from `@petal/ui`, which CSS hides when there is no keyboard (`html[data-keys=off]`).
- UI follows the TUI look: JetBrains Mono, box-drawn panels, `ink`/`paper` themes from the tokens in `packages/ui/src/tokens.css`, short fades and slides only.
- Tests sit next to the code (`*.test.ts(x)`). App tests use `src/test/fakes.ts` (fake API and socket); voice tests use mediasoup-client's `FakeHandler` against a real router.
