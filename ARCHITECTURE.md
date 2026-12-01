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
