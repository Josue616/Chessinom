<div align="center">

<img src="client/public/sprites/wK.svg" alt="Chessinom" width="64" />

# CHESSINOM

**Real-time multiplayer chess with Hi-Bit Pixel Art 2.5D aesthetics, tactile game feel, and zero friction.**

[![Play Free](https://img.shields.io/badge/Play_Free-chessinom.amtservice.sbs-e6b450?style=for-the-badge&logo=chessdotcom&logoColor=18141c)](https://chessinom.amtservice.sbs/)
[![MIT License](https://img.shields.io/badge/License-MIT-6c8b65?style=for-the-badge)](LICENSE)
[![Docker Ready](https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=for-the-badge&logo=docker&logoColor=white)](Dockerfile)
[![TypeScript](https://img.shields.io/badge/TypeScript-React_%2B_Node-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](package.json)

### 🎮 Play right now for free — no accounts, no sign-up:
**[👉 https://chessinom.amtservice.sbs/](https://chessinom.amtservice.sbs/)**

Create a room, share the code or invite link with a friend, and start playing immediately on desktop or mobile.

</div>

---

## Screenshots

### Desktop Gameplay (2.5D Board + Move History with Piece Icons)
<p align="center">
  <img src="docs/screenshots/gameplay-desktop.png" alt="Chessinom 2.5D desktop gameplay" width="900" />
</p>

### Zero-Friction Lobby
<p align="center">
  <img src="docs/screenshots/lobby.png" alt="Chessinom lobby" width="900" />
</p>

### Mobile Experience (Landscape & Portrait)
<p align="center">
  <img src="docs/screenshots/gameplay-mobile-landscape.png" alt="Chessinom mobile landscape view" width="610" />
  <img src="docs/screenshots/gameplay-mobile-portrait.png" alt="Chessinom mobile portrait view" width="230" />
</p>

---

## Key Features

* **True Hi-Bit Pixel Art 2.5D Without Heavy 3D Engines:**
  * Real CSS 3D tabletop perspective (`preserve-3d`), solid wooden slab with **4 beveled 3D side faces**, and ambient shadow cast onto the dark table.
  * Crisp `32×48 px` pixel-art pieces standing upright as 2.5D *standees* with exact counter-rotation, flat contact shadows on each square, and sharp pixel rendering (`image-rendering: pixelated`).
  * Smooth physical **180° board rotation** with synchronized piece and coordinate (`a–h`, `1–8`) counter-rotation.
* **Tactile Gameplay & Game Feel:**
  * Seamless **drag & drop** and **click/tap-to-move** backed by exact 2D projective homography across the 3D-tilted board (zero dead zones or inverted coordinates when playing Black).
  * Castling supported both by moving the King two squares and by clicking/dragging the King onto your own Rook.
  * Spring physics with Framer Motion, subtle screen shake, and pixel dust/spark bursts on captures and checks.
  * **Clean procedural SFX (no background music):** Web Audio API wood taps with `±5%` pitch variation, board-flip wood slide sound, quick mute toggle, and reliable **background-tab audio + tab title alerts** when your opponent moves while you are on another tab.
* **Official FIDE Rules & Authoritative Server:**
  * Instant optimistic validation on the client with `chess.js` and single-source-of-truth validation on the server.
  * Full support for kingside/queenside castling, *en passant*, visual pawn promotion modal, check, checkmate, stalemate, threefold repetition, insufficient material, 50-move rule, and mutual draw agreement.
* **Zero-Friction Multiplayer & Internationalization:**
  * **English (default) & Spanish (`EN / ES`)** language switcher available in both the Lobby and during matches.
  * Ephemeral in-memory rooms with automatic 45-minute inactivity TTL cleanup — **no database required**.
  * Configurable time controls (`Unlimited`, `5 min`, `10 min`, `15 min`) with server-authoritative clocks (starting after the opening move) and visual low-time alert under 30 seconds.
  * Automatic seat reconnection via `sessionStorage` token + instant state resync when returning from a background tab.
  * Automatic **spectator mode** for the 3rd+ visitor and one-click **rematch** with automatic color inversion.
* **Compact HUD & Navigable Move History:**
  * Move history displaying **pixel-art piece sprite icons**, capture (`×`) and check (`+`/`#`) highlights, auto-scroll, and clickable or `←` `→` keyboard turn inspection.
  * Captured pieces tray, material advantage badge (`+3`), and zero-layout-shift responsive design (`100dvh`, `tabular-nums`, dedicated 2-column mobile landscape layout, and collapsible move history drawer in portrait).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide React |
| **Chess Engine** | `chess.js` (client + server) |
| **Backend & Realtime** | Node.js 20, Express 4, Socket.IO 4, TypeScript |
| **Audio** | Procedural Web Audio API + in-memory WAV background-tab fallback (optional `/public/sfx/` overrides) |
| **Deployment** | Multi-stage Docker (`node:20-alpine`) single container + `docker-compose.yml` |

---

## Project Structure

```text
chessinom/
├── Dockerfile                   # Multi-stage build (frontend + backend in one container)
├── docker-compose.yml           # Single-command production deployment on port 3000
├── package.json                 # Root monorepo scripts (dev, build, start)
├── docs/screenshots/            # Application screenshots
├── client/                      # Frontend (Vite + React + TS + Tailwind)
│   ├── public/
│   │   ├── sprites/             # 32×48 Hi-Bit Pixel Art pieces (wP..bK) & board textures
│   │   └── sfx/                 # Optional custom .ogg / .wav sound effects
│   └── src/
│       ├── components/          # Board25D, PieceSprite, SidePanel, PlayerStrip, Lobby, modals
│       ├── hooks/               # useChessRoom (Socket.IO + clocks), useViewportLayout
│       └── utils/               # i18n (EN/ES), soundManager (procedural SFX), material
└── server/                      # Backend (Node + Express + Socket.IO)
    └── src/
        ├── index.ts             # HTTP server, Socket.IO, /health & SPA static serving
        ├── roomManager.ts       # In-memory rooms, 45m TTL, authoritative clocks & chess.js
        └── types.ts             # Shared protocol types
```

---

## Local Setup & Deployment

### Option 1: Docker (Recommended for production)

```bash
git clone https://github.com/Josue616/Chessinom.git
cd Chessinom
docker compose up --build
```

The app will be served at **`http://localhost:3000`** (with a healthcheck endpoint at `/health`).

### Option 2: Local Development with Node.js (v20+)

```bash
git clone https://github.com/Josue616/Chessinom.git
cd Chessinom

# 1. Install root, server, and client dependencies
npm run install:all

# 2. Start in development mode (Express/Socket.IO + Vite HMR)
npm run dev
```

* Frontend dev server: `http://localhost:5173` (proxies `/socket.io` and `/health` automatically).
* Backend HTTP / WebSocket server: `http://localhost:3000`.

### Unified Production Build

```bash
npm run build
npm start
```

### Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | HTTP/WebSocket server port |
| `NODE_ENV` | `production` | Runtime environment |

---

## Socket.IO Protocol

### Client → Server
* `room:create` `{ preferredColor: 'w' | 'b' | 'random', timeControl: number | null }`
* `room:join` `{ roomId: string, playerToken?: string }`
* `game:move` `{ roomId: string, from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n' }`
* `game:resign` `{ roomId: string }`
* `game:draw_offer` / `game:draw_accept` / `game:draw_decline` `{ roomId: string }`
* `game:rematch_request` `{ roomId: string }`

### Server → Client
* `room:role` `{ role: 'w' | 'b' | 'spectator', playerToken?: string }`
* `room:state` Full authoritative game snapshot (`fen`, `pgn`, `history`, `turn`, `lastMove`, `inCheck`, `status`, `winner`, `endReason`, `clocks`, `playersConnected`, `spectatorCount`, `drawOfferFrom`, `rematchVotes`)
* `game:move_applied` Move confirmation with effect flags (`captured`, `isCastle`, `isCheck`, `isPromotion`, `isGameOver`)
* `game:clock_sync` Periodic authoritative clock sync
* `room:error` `{ message: string }`

---

## Customizing Sound Effects (SFX)

Chessinom synthesizes all wooden taps and alerts procedurally via the **Web Audio API** with zero external audio assets. To use your own `.ogg` or `.wav` files, place them in `client/public/sfx/` (`select`, `move`, `capture`, `castle`, `check`, `flip`, `gameOver`) and load them with `soundManager.loadCustomFiles(...)`. See [client/public/sfx/README.md](client/public/sfx/README.md) for details.

---

## Contributing

Contributions, bug reports, and feature ideas are welcome!

1. Fork the repository.
2. Create your feature branch: `git checkout -b feat/my-feature`.
3. Verify a clean production build: `npm run build`.
4. Open a Pull Request describing your changes.

---

## License

Distributed under the **MIT** License. See [LICENSE](LICENSE) for more information.
