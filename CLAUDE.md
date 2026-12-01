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
pnpm dev                              # server :3000 + web :5173
pnpm dev:desktop                      # Electron (renderer on :5174)
pnpm turbo lint typecheck test        # what CI runs, plus format:check and build
pnpm --filter @petal/server db:generate --name <change>   # new migration after editing schema.ts
```

Run Prettier from the repo root: `.prettierignore` (which excludes the built RNNoise worklet source) is only picked up there.

Server tests need Postgres running (`pnpm infra:up`); they recreate a `petal_test` database. Migrations run at server start.

## Architecture

- **Contract first.** Every socket event and REST payload is a Zod schema in `packages/protocol`. The server validates socket input in `handle()` (`apps/server/src/socket/register.ts`) and replies `{ ok, data } | { ok: false, error }`. Add or change the schema there first.
- **Rooms.** `user:<id>` (all of a user's sockets), `server:<id>` (members), `voice:<channelId>` (call participants). DM traffic goes to each participant's user room. Chat broadcasts use the `audience` returned by `MessageService.channelFor`.
- **Channels.** Server channels are `text`/`voice`; DMs are channels of type `dm` with `dm_participants`, so messages, reactions, attachments, mentions, reads, typing, nudges, threads and calls share one code path. Thread replies are messages with `thread_id` set; they stay out of the channel timeline and unread counts.
- **Voice.** `apps/server/src/voice`: worker pool with one `WebRtcServer` per worker on `RTC_PORT + i`, a `VoiceRoom` (router, peers, transports, producers, consumers, `AudioLevelObserver`) per channel, created on first join and closed when empty. Without `RTC_ANNOUNCED_IP` the announced address is the machine's LAN IPv4, since Firefox ignores loopback candidates. Client side is the framework-free `VoiceSession` (`packages/app/src/voice/session.ts`) feeding small stores that React reads. Camera uses 3-layer simulcast with the layer picked from tile width. DM calls ring the other participants.
- **Presence** lives in memory on the server (`services/presence.ts`): sockets per user, chosen status from the `user` row, idle from the client (OS idle on desktop).
- **Platform adapter.** `packages/app` never touches Electron. It receives a `Platform` (`packages/app/src/platform/types.ts`); web and desktop each implement it. Desktop features (screen picker, tray, badges, notifications focus, idle, updates) go through the preload bridge in `apps/desktop/src/preload`.
- **Storage.** `services/storage.ts` has local disk and S3 drivers; files are served through `/api/files/*` either way.

## Conventions

- Imports across folders use package aliases: `#app/…`, `#server/…`, `#server-test/…`, `#desktop/…` (package.json `imports` + base tsconfig `paths`). ESLint rejects `../` imports.
- Prettier: 4-space indent (2 for YAML). Run `pnpm format`.
- Interface text comes from `@petal/strings`, written in natural case; `petal/no-ui-literals` rejects text typed into components. The tui style lowercases with CSS, so anything showing user content (names, messages, channel and server names, topics, file names) needs `petal-content` or `<Content>` from `#app/lib/rich`; use `rich()`/`named()` for templates that embed it.
- Phone and touch layouts key off `PHONE` and `NO_KEYS` in `#app/lib/media`. Key hints go through `Kbd` / `CloseKey` from `@petal/ui`, which CSS hides when there is no keyboard (`html[data-keys=off]`).
- UI follows the TUI look: JetBrains Mono, box-drawn panels, `ink`/`paper` themes from the tokens in `packages/ui/src/tokens.css`, short fades and slides only.
- Tests sit next to the code (`*.test.ts(x)`). App tests use `src/test/fakes.ts` (fake API and socket); voice tests use mediasoup-client's `FakeHandler` against a real router.
