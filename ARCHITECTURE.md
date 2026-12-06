# Architecture

- **Contract first.** Every socket event and REST payload is a Zod schema in `packages/protocol`. The server validates socket input in `handle()` (`apps/server/src/socket/register.ts`) and replies `{ ok, data } | { ok: false, error }`. Add or change the schema there first.
- **Rooms.** `user:<id>` (all of a user's sockets), `server:<id>` (members), `voice:<channelId>` (call participants). DM traffic goes to each participant's user room. Chat broadcasts use the `audience` returned by `MessageService.channelFor`.
- **Channels.** Server channels are `text`/`voice`; DMs are channels of type `dm` with `dm_participants`, so messages, reactions, attachments, mentions, reads, typing, nudges, threads and calls share one code path. Thread replies are messages with `thread_id` set; they stay out of the channel timeline and unread counts.
- **Voice.** `apps/server/src/voice`: worker pool with one `WebRtcServer` per worker on `RTC_PORT + i`, a `VoiceRoom` (router, peers, transports, producers, consumers, `AudioLevelObserver`) per channel, created on first join and closed when empty. Without `RTC_ANNOUNCED_IP` the announced address is the machine's LAN IPv4, since Firefox ignores loopback candidates. Client side is the framework-free `VoiceSession` (`packages/app/src/voice/session.ts`) feeding small stores that React reads. Camera uses 3-layer simulcast with the layer picked from tile width. DM calls ring the other participants.
- **Presence** lives in memory on the server (`services/presence.ts`): sockets per user, chosen status from the `user` row, idle from the client (OS idle on desktop).
- **Platform adapter.** `packages/app` never touches Electron. It receives a `Platform` (`packages/app/src/platform/types.ts`); web and desktop each implement it. Desktop features (screen picker, tray, badges, notifications focus, idle, updates) go through the preload bridge in `apps/desktop/src/preload`.
- **Storage.** `services/storage.ts` has local disk and S3 drivers; files are served through `/api/files/*` either way.

## Protocol versioning

`packages/protocol/src/version.ts` holds two integers. `PROTOCOL` is the contract a build speaks; `MIN_PROTOCOL` is the oldest client the server accepts. App versions are for people and the updater; only the protocol decides compatibility.

- Clients send `protocol` in the socket handshake auth and an `x-petal-protocol` header on REST and auth requests. Missing counts as 0.
- The server refuses older clients: the socket middleware fails with `UPGRADE_REQUIRED` and `{ min, latest }`, REST answers `426`. Health, `/api/files/*` and `GET /api/auth/*` (links opened from email and OAuth) are exempt.
- `ready` carries `protocol` and `minProtocol`. A refused client shows a blocking update screen (desktop downloads and installs through the updater, web reloads); a supported but older client gets a reload notice or a background update check.
- Change policy: additive changes (optional fields, new events) need no bump. Reshape or rename by supporting both shapes in the server and bumping `PROTOCOL`. Raise `MIN_PROTOCOL` only when the old shape is dropped. Release order is in DEPLOY.md.
- A deploy restarts the single server process, so sockets reconnect and calls rejoin; the version check runs again on every reconnect.

## Running more than one server

Petal runs as one process, and much of its live state is in that process's memory. This is the plan for when one process isn't enough. None of it is built.

**When to do it:** sustained CPU on the single instance (mediasoup workers and socket fan-out share it), or a need for deploys that don't drop calls. Before that, more `RTC_WORKERS` on a bigger machine is simpler.

- **Shared prerequisites.** Redis for shared state, and the S3 storage driver, since the local disk driver is only visible to the process that wrote the file. Migrations, which run at startup, need a Postgres advisory lock so instances starting together don't race. Background jobs such as the orphaned-upload sweep should run on one instance at a time (the same lock, or a Redis lease); they're idempotent, so overlap only wastes work.
- **Sockets.** `@socket.io/redis-adapter` so rooms (`user:`, `server:`, `channel:`, `voice:`) and broadcasts span instances; `realtime.syncChannels` and the `audience` lists keep working unchanged on top of it. Sticky sessions at the load balancer matter only for the long-polling fallback, and Petal connects over websockets only, so they're mostly unnecessary.
- **Presence.** `services/presence.ts` keeps each user's sockets and idle flags in a map. That moves to Redis: per-user socket entries with a heartbeat TTL, so a crashed instance's sockets expire on their own. Chosen status already lives in the `user` row. The "last sent" de-duplication can stay per instance, since a repeated presence event is harmless.
- **Voice.** A mediasoup router and its transports can't span processes, so a channel's call lives on one instance.
    - A Redis registry maps `voice:<channelId>` to the instance hosting it, set on first join and cleared when the room empties.
    - `voice:join` on any other instance answers with the host's address, and the client opens its voice signalling socket there. Chat and presence stay on the client's main connection.
    - The per-user session (which call you're in, used for "moved to another device"), the reconnect grace timers and the move placements go in the same registry, keyed by user.
    - Moderation state already lives in Postgres.
- **Desktop sign-in handoffs.** `services/handoffs.ts` remembers, for 15 minutes, which one-time tokens each browser handoff page handed out, so the page can tell when the desktop app has used one. Any instance can serve the page, the token and the app's redemption, so these records move to Redis with a TTL.
- **Rate limits.** The token buckets from `services/limits.ts` move to Redis (an atomic script per take), and better-auth's limiter switches to its secondary-storage backend, so limits hold across instances.
- **Deploys** become rolling with a drain, so calls stop dropping on every deploy:
    1. The instance stops accepting new voice rooms and new sockets; the load balancer sends new connections elsewhere.
    2. It waits for its calls to end, up to a timeout, after which the remaining calls rejoin elsewhere the way they do on a restart today.
    3. It restarts. Chat sockets reconnect to any instance immediately.
