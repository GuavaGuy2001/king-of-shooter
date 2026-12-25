# King of Shooter

King of Shooter is a browser-based 5v5 tactical first-person shooter. It uses Three.js and Vite. It supports local play with bots and online play with humans through a WebSocket relay.

## Features

- 5v5 matches: Alpha vs Bravo.
- 10 maps.
- Bots fill empty slots.
- Human players can join the same room and see the same match.
- Weapons, grenades, flashbangs, buying, scoreboard, and settings.
- Host-authoritative multiplayer: one player runs bots, clock, and score, then shares state.
- Shared room state through BroadcastChannel or WebSocket.

## Tech stack

- Vite
- Three.js
- Node.js
- ws (WebSocket)

## Requirements

- Node.js 18 or newer.
- npm.

## Install

```bash
npm install
```

## Run in development

```bash
npm run dev
```

Open the local URL shown by Vite. The dev server proxies `/ws` to `ws://127.0.0.1:3000`.

## Build

```bash
npm run build
```

The build output goes to `dist/`.

## Run the production server

```bash
npm run start
```

The server serves `dist/` and the WebSocket relay at `/ws`. It listens on port `3000` by default. Set `PORT` to change the port. Set `HOST` to change the bind address.

Health check:

```text
GET /healthz
```

## Controls

- Move: W A S D
- Look: Mouse
- Fire: Left click
- Scope / cycle zoom: Right click
- Reload: R
- Pick up weapon: E
- Drop primary weapon: G
- Weapon slots: 1 2 3 4
- Quick switch: Q
- Crouch: Ctrl
- Jump: Space
- Walk silently: Shift
- Buy menu: B
- Scoreboard: Tab
- Pause menu: Esc
- Melee attack: F
- Throw grenade / flashbang: 4 + Left click

## Multiplayer setup

By default, the frontend uses the current origin for WebSocket traffic.

To use a separate backend, set `VITE_BACKEND_URL` before building:

```bash
# Windows (cmd)
set VITE_BACKEND_URL=https://kos.up.railway.app
npm run build

# Linux / macOS
VITE_BACKEND_URL=https://kos.up.railway.app npm run build
```

If `VITE_BACKEND_URL` is not set, the frontend connects to the same origin.

## Deployment

Backend:

1. Deploy this project to Railway or another Node host.
2. Start command: `npm run start`.
3. Make sure `PORT` is provided by the host.
4. Check `https://your-backend.example/healthz`.
5. Check `wss://your-backend.example/ws`.

Frontend:

1. Build with `VITE_BACKEND_URL` set to the backend URL.
2. Upload the contents of `dist/` to the static host root.
3. Open the frontend URL and hard refresh.

## Project structure

- `src/`: game source.
- `public/`: static assets.
- `server.js`: static server and WebSocket relay.
- `dist/`: production build output.

## Notes

- The server does not restrict WebSocket origin.
- Changes are local until you build and deploy.