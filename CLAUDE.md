# Petal

A browser-based video calling app for learning WebRTC hands-on. No auth — users enter a username and join a single room (max 4 participants). Uses mediasoup as an SFU so WebRTC primitives are exposed directly rather than hidden behind an SDK.

## Project Structure

```
video-call-poc/
├── deploy.md               # VPS deployment instructions (Caddy + Let's Encrypt)
├── server/
│   ├── index.js            # Express + Socket.io server; all signaling event handlers
│   ├── mediasoupConfig.js  # mediasoup Worker, Router, and WebRtcTransport options
│   └── room.js             # Singleton room: peers, transports, producers, consumers, screenShare slot
└── client/
    ├── vite.config.js      # Proxies /socket.io → backend (port 3000)
    ├── src/
    │   ├── socket.js           # Socket.io client singleton
    │   ├── App.jsx             # Top-level: switches between JoinScreen and VideoGrid; control bar
    │   ├── hooks/useRoom.js    # All WebRTC logic — the core of the app
    │   └── components/
    │       ├── JoinScreen.jsx  # Username input
    │       ├── VideoGrid.jsx   # Responsive 1–4 tile layout; screen share tile + maximize mode
    │       ├── VideoTile.jsx   # Single video tile; mute/cam-off indicators; isScreen mode
    │       └── DevicePicker.jsx # Camera and microphone input selectors
```

## Architecture

**Topology: SFU (Selective Forwarding Unit)**

Each client sends one video+audio stream up to the mediasoup server. The server forwards each participant's stream down to every other participant. Clients upload once regardless of how many others are in the room.

```
Browser (mediasoup-client)         Node.js (mediasoup SFU)
        │                                   │
        │── Socket.io (signaling) ─────────▶│
        │◀─ routerRtpCapabilities ──────────│
        │                                   │
        │── create-transport (send) ───────▶│ router.createWebRtcTransport()
        │◀─ ICE/DTLS params ────────────────│
        │── connect-transport (DTLS) ──────▶│ transport.connect()
        │── produce (video+audio+screen) ───▶│ transport.produce()
        │                                   │── broadcast new-producer to others
        │                                   │
        │── create-transport (recv) ───────▶│ router.createWebRtcTransport()
        │── consume { producerId } ─────────▶│ transport.consume()
        │◀─ consumer params ────────────────│
        │── resume-consumer ───────────────▶│ consumer.resume()
        │                                   │
   [video renders]              [media forwarded, never decoded]
```

## Signaling Events (Socket.io)

| Event | Direction | Purpose |
|---|---|---|
| `join-room` | client → server | Join with a username |
| `room-joined` | server → client | Router RTP capabilities + existing producers (incl. `appData`) |
| `room-full` | server → client | Rejected — room at capacity |
| `create-transport` | client → server | Request a WebRtcTransport (send or recv) |
| `connect-transport` | client → server | Complete DTLS handshake |
| `produce` | client → server | Start sending a track; passes `appData: { type: 'screen' }` for screen share |
| `new-producer` | server → others | Notify peers of a new producer to consume (includes `appData`) |
| `consume` | client → server | Request a consumer for a remote producer |
| `resume-consumer` | client → server | Unpause consumer after setup |
| `peer-left` | server → all | Peer disconnected, remove their tile |
| `producer-state` | client → server | Local mic/camera muted or unmuted |
| `peer-producer-state` | server → others | Relay mute state to other peers |
| `stop-screen-share` | client → server | End screen share cleanly |
| `screen-share-ended` | server → all | Drop screen share consumer/tile |
| `screen-share-superseded` | server → old sharer | A newer screen share has taken over |
| `video-orientation` | server → others | Relay mobile camera rotation (`0\|90\|180\|270`) from mediasoup's `videoOrientationChanged` producer event |
| `chat-message` | client → server | Send a chat message (`{ text }`) |
| `chat-message` | server → others | Broadcast to all other peers (`{ username, text, timestamp }`) — sender adds their own message optimistically, so server uses `socket.broadcast` |

## Key WebRTC Concepts in `useRoom.js`

- **Device** (`mediasoup-client`) — represents the browser's WebRTC capabilities; must be loaded with the router's RTP capabilities before creating transports
- **SendTransport** — one per client; fires `connect` (DTLS) and `produce` (new track) events that are forwarded to the server via Socket.io
- **RecvTransport** — one per client; used to create all consumers (one per remote producer)
- **Producer** — a local MediaStreamTrack registered with the SFU; each client has up to 3 (video, audio, screen)
- **Consumer** — a remote track received from the SFU; starts paused and must be explicitly resumed
- **appData** — metadata attached to producers; `{ type: 'screen' }` distinguishes screen share producers from camera producers without a separate signaling path
- **`peerTracksRef`** — accumulates audio and video tracks per peer; `consumeProducer` filters out any existing track of the same `kind` before pushing a new one, preventing duplicate tracks (and the echo/double-audio they cause) if the same producer is consumed twice

## Features

### UI Theme
The client uses **Solarized Light** colors via a `sol-*` token set defined in `tailwind.config.js` (`sol-base3` through `sol-base02`, plus `sol-blue`, `sol-cyan`, `sol-red`, etc.). The app chrome — background, control bar, join screen — uses these tokens. Video tiles keep a dark background (`bg-gray-900`) because it's behind live video and contrasts better. Font is **Jost** (300/400/500/600 weights), loaded via `<link>` preconnect in `index.html` and set as `font-sans` in Tailwind so all text inherits it without explicit classes.

### Tile Animations
`tailwind.config.js` defines `tile-enter` (scale 0.93→1, opacity 0→1, 250ms ease-out) and `tile-exit` (reverse, 250ms ease-in) keyframes. `VideoTile`'s default wrapper always carries `animate-tile-enter` — CSS animations fire once on mount and don't restart on re-renders, so new tiles fade in automatically. When `peer-left` arrives, `useRoom.js` sets `leaving: true` on the peer in state (switching the tile to `animate-tile-exit`) and removes the peer after 260ms, giving the animation time to complete before the DOM node is gone.

### Speaking Border
Each `VideoTile` creates an `AudioContext` + `AnalyserNode` connected to its `stream` (`source → analyser` only — no connection to `destination` so there's no double audio output). A `requestAnimationFrame` loop computes the average frequency-bin value from a 512-point FFT; when it exceeds 8/255 the tile wrapper switches to `ring-sol-cyan` with a 200ms CSS transition. A 400ms debounce timer prevents the ring from flickering on brief pauses. The ring is suppressed when `audioMuted` is true or the tile is a screen share (`isScreen`).

### Text Chat
In-memory only — history is lost when the tab closes, no backend persistence. `messages` (array of `{ username, text, timestamp, isLocal }`) and `sendMessage()` live in `useRoom.js`. Chat UI state (`chatOpen`, `unread`) lives in `App.jsx`. Sender adds their own message optimistically with `isLocal: true` and emits `chat-message { text }` to the server; the server broadcasts `{ username, text, timestamp }` to all other peers via `socket.broadcast` (no echo back). `ChatSidebar.jsx` is always mounted as a fixed `w-80 z-40` overlay that slides via `translate-x` transition so scroll position and messages survive open/close cycles. A FAB (`fixed bottom-6 right-6 z-50`) toggles the sidebar and shows an unread count badge (capped at "9+") when the sidebar is closed and new messages arrive.

### Mobile Camera Rotation
mediasoup fires `videoOrientationChanged` on a video producer when the sender's RTP orientation header changes (e.g. phone rotated). The server relays this as a `video-orientation` event with `{ peerId, rotation }`. Clients store `rotation` per peer in the `peers` map; `VideoTile` applies `transform: rotate(Ndeg) scale(16/9)` — the scale compensates for the dimension swap inside the 16:9 container. Only handles browsers that send the RTP orientation extension (Android Chrome, Firefox); iOS Safari bakes rotation into pixels and won't trigger this event.

### Mic / Camera Controls
`toggleMic()` and `toggleCamera()` in `useRoom.js` disable the track locally (`track.enabled = false`) and emit `producer-state` so other peers show a mute indicator on the relevant `VideoTile`. The local tile also shows the indicator. Peers' states are stored as `audioMuted`/`videoMuted` in the `peers` map.

### Device Picker
`DevicePicker.jsx` enumerates available cameras and microphones via `navigator.mediaDevices.enumerateDevices()`. Switching devices calls `producer.replaceTrack()` on the relevant producer — the SFU keeps the same producer ID and remote peers see the switch seamlessly. Listens to `devicechange` to detect newly plugged-in hardware.

### Screen Sharing
`startScreenShare()` calls `navigator.mediaDevices.getDisplayMedia({ video: true })` (no extra constraints — lets the OS native picker handle source selection) and produces the track on the existing send transport with `appData: { type: 'screen' }`.

- Only one screen share active at a time; newer supersedes older (`room.screenShare` slot on the server)
- Screen producers are routed to `screenShare` state on the client, not merged into the camera stream
- `VideoGrid` shows a full-width screen tile above the camera grid; a maximize button (⤢) switches to a side-by-side layout with cameras in a 176px sidebar
- Screen shares don't count toward the 4-participant limit (reuse the existing peer's send transport)
- `getDisplayMedia` is feature-detected; the button is hidden on platforms that don't support it (e.g. iOS Safari)
- Browser's native "Stop sharing" button is handled via `track.onended`

## Room State (`room.js`)

- `peers` — `Map<socketId, { username, transportIds[], producerIds[] }>`
- `transports` — `Map<transportId, transport>`
- `producers` — `Map<producerId, { producer, peerId, appData }>`
- `consumers` — `Map<consumerId, consumer>`
- `screenShare` — `{ producerId, peerId } | null` — enforces the one-at-a-time screen share constraint

## Running Locally

```bash
# Terminal 1 — backend (port 3000)
cd server && npm install && npm start

# Terminal 2 — frontend (port 5173)
cd client && npm install && npm run dev
```

Open `http://localhost:5173` in 2–4 tabs with different usernames. The Vite dev server proxies `/socket.io` to the backend, so no CORS configuration is needed during development.

## Dependencies

**Server:** `express`, `socket.io`, `mediasoup` (requires `python3`, `make`, `g++` for native build)

**Client:** `react`, `mediasoup-client`, `socket.io-client`, `tailwindcss`, `vite`; Jost font via Google Fonts CDN (no npm package)
