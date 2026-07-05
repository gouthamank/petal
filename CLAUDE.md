# Petal

A browser-based Discord-like app for learning WebRTC hands-on. No auth — users enter a username and see a sidebar of text and voice channels. Voice channels use mediasoup as an SFU so WebRTC primitives are exposed directly rather than hidden behind an SDK. Camera is off by default; audio starts on join.

## Project Structure

```
video-call-poc/
├── DEPLOY.md                   # VPS deployment instructions (Docker + Let's Encrypt)
├── server/
│   ├── index.js                # Express + Socket.io server; all signaling event handlers
│   ├── mediasoupConfig.js      # mediasoup Worker, Router, and WebRtcTransport options
│   ├── channelManager.js       # Multi-channel state: text channels + voice channels
│   └── test/
│       └── channelManager.test.js  # node:test suite for channelManager
└── client/
    ├── vite.config.js          # Proxies /socket.io → backend (port 3000); vitest config
    ├── src/
    │   ├── socket.js               # Socket.io client singleton
    │   ├── App.jsx                 # Top-level layout: Sidebar + main content + VoiceCallBar
    │   ├── hooks/
    │   │   ├── useChannels.js      # Channel list, navigation, voice membership — no WebRTC
    │   │   └── useVoiceChannel.js  # All WebRTC logic for the active voice channel
    │   ├── components/
    │   │   ├── JoinScreen.jsx      # Username input (shown before entering the app)
    │   │   ├── Sidebar.jsx         # Left rail: text channels, voice channels + member lists
    │   │   ├── TextChannelView.jsx # Full-height message feed + input for active text channel
    │   │   ├── VoiceCallBar.jsx    # Bottom bar: connected status, mic/cam/screen controls, leave
    │   │   ├── VideoGrid.jsx       # Responsive tile layout; screen share tile + maximize mode
    │   │   ├── VideoTile.jsx       # Single video tile; speaking border, mute indicators
    │   │   └── DevicePicker.jsx    # Camera and microphone input selectors
    │   ├── utils/
    │   │   └── linkify.jsx         # Splits message text into plain strings + <a> URL elements
    │   └── test/
    │       ├── setup.js            # Vitest global setup (MediaStream stub)
    │       └── mockSocket.js       # Manual socket.js mock for hook tests
```

## Architecture

**Topology: SFU (Selective Forwarding Unit)**

Each client sends audio (and optionally video) up to the mediasoup server. The server forwards each participant's stream to every other participant in the same voice channel. One mediasoup router serves all voice channels — channels are namespaced by their own peer/transport/producer/consumer Maps in `channelManager.js`.

```
Browser (mediasoup-client)         Node.js (mediasoup SFU)
        │                                   │
        │── Socket.io (signaling) ─────────▶│
        │◀─ channel-definitions ────────────│  static channel list on connect
        │◀─ channel-list-state ─────────────│  live voice membership snapshot
        │                                   │
        │── join-voice-channel ────────────▶│ addPeer(), socket.join('voice:<id>')
        │◀─ routerRtpCapabilities ──────────│
        │                                   │
        │── create-transport (send) ───────▶│ router.createWebRtcTransport()
        │◀─ ICE/DTLS params ────────────────│
        │── connect-transport (DTLS) ──────▶│ transport.connect()
        │── produce (audio only at first) ──▶│ transport.produce()
        │                                   │── broadcast new-producer to voice channel
        │                                   │
        │── create-transport (recv) ───────▶│ router.createWebRtcTransport()
        │── consume { producerId } ─────────▶│ transport.consume()
        │◀─ consumer params ────────────────│
        │── resume-consumer ───────────────▶│ consumer.resume()
        │                                   │
   [audio/video renders]       [media forwarded, never decoded]
```

## Signaling Events (Socket.io)

| Event | Direction | Purpose |
|---|---|---|
| `channel-definitions` | server → client | Static list of text + voice channels on connect |
| `channel-list-state` | server → all | Snapshot of `{ channelId: [username] }` — sent on every join/leave |
| `join-voice-channel` | client → server | Join a voice channel `{ channelId, username }` → `{ routerRtpCapabilities, producers }` |
| `leave-voice-channel` | client → server | Leave current voice channel explicitly |
| `create-transport` | client → server | Request a WebRtcTransport (send or recv) |
| `connect-transport` | client → server | Complete DTLS handshake |
| `produce` | client → server | Start sending a track; `appData: { type: 'screen' }` for screen share |
| `close-producer` | client → server | Close a single producer (e.g. camera disabled) |
| `new-producer` | server → voice channel | Notify peers of a new producer to consume (includes `appData`) |
| `producer-closed` | server → voice channel | A peer closed one of their producers |
| `consume` | client → server | Request a consumer for a remote producer |
| `resume-consumer` | client → server | Unpause consumer after setup |
| `peer-left` | server → voice channel | Peer disconnected/left, remove their tile |
| `producer-state` | client → server | Local mic muted/unmuted |
| `peer-producer-state` | server → voice channel | Relay mute state to peers |
| `stop-screen-share` | client → server | End screen share cleanly |
| `screen-share-ended` | server → voice channel | Drop screen share consumer/tile |
| `screen-share-superseded` | server → old sharer | A newer screen share has taken over |
| `video-orientation` | server → voice channel | Relay mobile camera rotation (`0\|90\|180\|270`) |
| `chat-message` | client → server | Send `{ channelId, text }` to a text channel |
| `chat-message` | server → others | Broadcast `{ channelId, username, text, timestamp }` |

## Key WebRTC Concepts in `useVoiceChannel.js`

- **Device** (`mediasoup-client`) — represents the browser's WebRTC capabilities; loaded with router RTP capabilities on voice channel join
- **SendTransport** — one per client per voice channel session; fires `connect` (DTLS) and `produce` (new track) events
- **RecvTransport** — one per client; used to create all consumers (one per remote producer)
- **Producer** — a local MediaStreamTrack registered with the SFU; audio produced on join, video only when camera is enabled, screen optional
- **Consumer** — a remote track received from the SFU; starts paused and must be explicitly resumed
- **appData** — metadata attached to producers; `{ type: 'screen' }` distinguishes screen share producers
- **`peerTracksRef`** — accumulates audio and video tracks per peer; `consumeProducer` filters out any existing track of the same `kind` before pushing, preventing duplicate tracks on reconnect
- **`messagesByChannel`** — `{ [channelId]: message[] }` plain object in `useVoiceChannel` state; text messages from all channels accumulate here regardless of which voice channel you're in

## Features

### Channel Layout
Three-panel layout: **Sidebar** (left, 224px) + **main content** (flex-1) + optional **text panel** (right, 288px, only visible when in a voice channel). The sidebar shows text channels and voice channels with live member lists. Clicking a text channel switches the main view. Clicking a voice channel joins it and triggers WebRTC setup.

### Voice Channels
Audio-first — `getUserMedia({ audio: true, video: false })` on join. Camera is off by default. `enableCamera()` calls `getUserMedia({ video: true })` and produces the track on the existing send transport; `disableCamera()` closes the producer and stops the track. The server handles `close-producer` to notify peers. No participant limit.

### Text Channels (per-channel)
Two hardcoded channels: `#general`, `#random`. Messages are in-memory only (lost on server restart). Each `chat-message` event carries `channelId` so messages are scoped. `messagesByChannel` in `useVoiceChannel` accumulates all channels so switching text channels shows the right history without losing messages.

### VoiceCallBar
Shown at the bottom of the main area when connected to a voice channel. Shows channel name + "Connected", mic toggle, camera toggle, screen share toggle, device picker, and a Leave button. Camera button is red/off by default — unlike mic which starts active.

### UI Theme
**Solarized Light** colors via `sol-*` tokens in `tailwind.config.js`. Font is **Jost**, loaded via Google Fonts. Video tiles keep `bg-gray-900` (dark) because it sits behind live video. `sol-cyan` for voice channel active state; `sol-blue` for text channel active state.

### Tile Animations
`tile-enter` (scale 0.93→1, opacity 0→1, 250ms) and `tile-exit` keyframes in `tailwind.config.js`. `peer-left` sets `leaving: true` on the peer, switching the tile to `animate-tile-exit`, then removes the peer after 260ms.

### Speaking Border
Each `VideoTile` creates an `AudioContext` + `AnalyserNode` (not connected to destination — no echo). A `requestAnimationFrame` loop reads a 512-point FFT; average > 8/255 shows `ring-sol-cyan` with a 400ms debounce. Suppressed when muted or `isScreen`.

### Mobile Camera Rotation
mediasoup fires `videoOrientationChanged` on video producers; server relays as `video-orientation { peerId, rotation }`. `VideoTile` applies `transform: rotate(Ndeg) scale(16/9)`. iOS Safari bakes rotation into pixels — won't trigger.

### Screen Sharing
`getDisplayMedia({ video: true })`, produced with `appData: { type: 'screen' }`. One screen share per voice channel at a time; newer supersedes older. `VideoGrid` shows a full-width screen tile above the camera grid with a maximize button.

### Device Picker
`DevicePicker.jsx` uses `enumerateDevices()`. Switching calls `producer.replaceTrack()` — SFU keeps the same producer ID, remote peers see the switch seamlessly. Listens to `devicechange` for newly plugged-in hardware.

## Channel State (`channelManager.js`)

```
textChannels:  Map<channelId, { id, name, messages[] }>
voiceChannels: Map<channelId, { id, name, peers, transports, producers, consumers, screenShare }>
peerChannel:   Map<socketId, channelId>   // which voice channel a socket is in
```

Each voice channel holds its own `peers`, `transports`, `producers`, `consumers` Maps. The mediasoup router is shared across all channels. `getVoiceChannelSnapshot()` returns `{ channelId: [username] }` for the `channel-list-state` broadcast.

Hardcoded channels:
- Text: `general`, `random`
- Voice: `lounge`, `gaming`

## Running Locally

```bash
# Terminal 1 — backend (port 3000)
cd server && npm install && npm start

# Terminal 2 — frontend (port 5173)
cd client && npm install && npm run dev
```

Open `http://localhost:5173` in multiple tabs with different usernames. The Vite dev server proxies `/socket.io` to the backend, so no CORS configuration is needed during development.

## Dependencies

**Server:** `express`, `socket.io`, `mediasoup` (requires `python3`, `make`, `g++` for native build)

**Client:** `react`, `mediasoup-client`, `socket.io-client`, `tailwindcss`, `vite`; Jost font via Google Fonts CDN (no npm package)
