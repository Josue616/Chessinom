<div align="center">

<img src="client/public/sprites/wK.svg" alt="Chessinom" width="64" />

# CHESSINOM

**Ajedrez multijugador en tiempo real con estética Hi-Bit Pixel Art 2.5D, física táctil y cero fricción.**

[![Jugar Gratis](https://img.shields.io/badge/Jugar_Gratis-chessinom.amtservice.sbs-e6b450?style=for-the-badge&logo=chessdotcom&logoColor=18141c)](https://chessinom.amtservice.sbs/)
[![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-6c8b65?style=for-the-badge)](LICENSE)
[![Docker Ready](https://img.shields.io/badge/Docker-Multi--Stage-2496ED?style=for-the-badge&logo=docker&logoColor=white)](Dockerfile)
[![TypeScript](https://img.shields.io/badge/TypeScript-React_%2B_Node-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](package.json)

### 🎮 Juega ahora mismo gratis — sin registro ni cuentas:
**[👉 https://chessinom.amtservice.sbs/](https://chessinom.amtservice.sbs/)**

Crea una sala, comparte el código o el enlace con un amigo y comienza a jugar al instante desde PC o celular.

</div>

---

## Capturas de Pantalla

### Partida en Escritorio (Tablero 2.5D + Historial con Iconos)
<p align="center">
  <img src="docs/screenshots/gameplay-desktop.png" alt="Partida en Chessinom escritorio 2.5D" width="900" />
</p>

### Lobby Zero-Friction
<p align="center">
  <img src="docs/screenshots/lobby.png" alt="Lobby de Chessinom" width="900" />
</p>

### Experiencia Móvil (Horizontal y Vertical)
<p align="center">
  <img src="docs/screenshots/gameplay-mobile-landscape.png" alt="Chessinom en celular horizontal" width="610" />
  <img src="docs/screenshots/gameplay-mobile-portrait.png" alt="Chessinom en celular vertical" width="230" />
</p>

---

## Características Principales

* **Estética Hi-Bit Pixel Art 2.5D sin motores 3D pesados:**
  * Escenario con perspectiva CSS 3D real (`preserve-3d`), bloque de madera con las **4 caras laterales** y sombra proyectada sobre la mesa.
  * Piezas pixel art (`32×48 px`) levantadas tipo *standee* con contrarrotación exacta, sombras elípticas de contacto en la casilla y renderizado nítido (`image-rendering: pixelated`).
  * Giro físico del tablero **180°** con contrarrotación sincronizada de piezas y coordenadas (`a–h`, `1–8`).
* **Jugabilidad y *Game Feel*:**
  * Soporte fluido para **arrastrar y soltar (*drag & drop*)** y **clic/toque a destino**, con detección precisa por homografía proyectiva 3D (sin bugs en filas centrales ni al jugar con Negras).
  * Micro-animaciones con Framer Motion, *screen shake* sutil y partículas pixeladas al capturar o dar jaque.
  * **Audio procedural limpio (solo SFX, sin música de fondo):** golpes de madera sintetizados con Web Audio API, variación aleatoria de *pitch* (`±5%`), sonido de giro de tablero y opción de muteo rápido.
* **Reglas FIDE Oficiales y Autoridad en Servidor:**
  * Validación con `chess.js` en cliente (vista previa instantánea) y en servidor (autoridad única).
  * Soporte completo para enroque corto/largo, captura al paso (*en passant*), modal visual de coronación de peón, jaque, jaque mate, ahogado y tablas (triple repetición, insuficiencia de material, regla de 50 jugadas y acuerdo mutuo).
* **Multijugador Sin Cuentas (*Zero-Friction*):**
  * Salas efímeras en memoria RAM con limpieza automática (TTL de 45 minutos) — **no requiere base de datos**.
  * Controles de tiempo configurables (`Sin límite`, `5 min`, `10 min`, `15 min`) con relojes autoritativos sincronizados desde el servidor y alerta visual bajo los 30 segundos.
  * Reconexión automática de asiento mediante `playerToken` en `sessionStorage`.
  * **Modo espectador automático** para el 3.er visitante en adelante.
  * **Revancha** en la misma sala invirtiendo colores automáticamente al aceptar ambos jugadores.
* **Panel Lateral e Historial Navegable:**
  * Historial de jugadas con **iconos pixel art de cada pieza**, resaltado de capturas (`×`), jaques (`+`/`#`), scroll automático y navegación por clic o teclas `←` `→`.
  * Piezas capturadas por bando, ventaja material (`+3`) y diseño móvil optimizado sin saltos de layout (`100dvh`, `tabular-nums`, soporte *landscape* a 2 columnas y cajón de historial en *portrait*).

---

## Stack Tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide React |
| **Motor de Ajedrez** | `chess.js` (cliente + servidor) |
| **Backend & Tiempo Real** | Node.js 20, Express 4, Socket.IO 4, TypeScript |
| **Audio** | Web Audio API procedural (con soporte opcional para archivos en `client/public/sfx/`) |
| **Empaquetado** | Docker multi-stage (`node:20-alpine`) en un único contenedor + `docker-compose.yml` |

---

## Estructura del Proyecto

```text
chessinom/
├── Dockerfile                   # Build multi-stage (cliente + servidor en 1 contenedor)
├── docker-compose.yml           # Despliegue inmediato en puerto 3000
├── package.json                 # Scripts raíz del monorepo (dev, build, start)
├── docs/screenshots/            # Capturas del proyecto
├── client/                      # Frontend (Vite + React + TS + Tailwind)
│   ├── public/
│   │   ├── sprites/             # Piezas 32×48 Hi-Bit Pixel Art (wP..bK) y texturas
│   │   └── sfx/                 # Carpeta opcional para efectos .ogg / .wav propios
│   └── src/
│       ├── components/          # Board25D, PieceSprite, SidePanel, PlayerStrip, Lobby, modales
│       ├── hooks/               # useChessRoom (Socket.IO + relojes), useViewportLayout
│       └── utils/               # soundManager (Web Audio SFX), material (capturas/ventaja)
└── server/                      # Backend (Node + Express + Socket.IO)
    └── src/
        ├── index.ts             # Servidor HTTP, Socket.IO, /health y archivos estáticos SPA
        ├── roomManager.ts       # Salas en RAM, TTL 45m, relojes autoritativos y chess.js
        └── types.ts             # Tipos compartidos del protocolo
```

---

## Instalación y Uso Local

### Opción 1: Con Docker (Recomendado para producción)

```bash
git clone https://github.com/Josue616/Chessinom.git
cd Chessinom
docker compose up --build
```

La aplicación quedará disponible en **`http://localhost:3000`** (con *healthcheck* en `/health`).

### Opción 2: Desarrollo local con Node.js (v20+)

```bash
git clone https://github.com/Josue616/Chessinom.git
cd Chessinom

# 1. Instalar dependencias de raíz, servidor y cliente
npm run install:all

# 2. Iniciar en modo desarrollo (Express/Socket.IO + Vite HMR)
npm run dev
```

* Frontend en desarrollo: `http://localhost:5173` (con proxy automático hacia `/socket.io` y `/health`).
* Backend API / Socket.IO: `http://localhost:3000`.

### Compilar y ejecutar build unificado de producción

```bash
npm run build
npm start
```

### Variables de entorno

| Variable | Por defecto | Descripción |
| :--- | :--- | :--- |
| `PORT` | `3000` | Puerto HTTP/WebSocket del servidor |
| `NODE_ENV` | `production` | Entorno de ejecución |

---

## Protocolo Socket.IO

### Cliente → Servidor
* `room:create` `{ preferredColor: 'w' | 'b' | 'random', timeControl: number | null }`
* `room:join` `{ roomId: string, playerToken?: string }`
* `game:move` `{ roomId: string, from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n' }`
* `game:resign` `{ roomId: string }`
* `game:draw_offer` / `game:draw_accept` / `game:draw_decline` `{ roomId: string }`
* `game:rematch_request` `{ roomId: string }`

### Servidor → Cliente
* `room:role` `{ role: 'w' | 'b' | 'spectator', playerToken?: string }`
* `room:state` Snapshot completo (`fen`, `pgn`, `history`, `turn`, `lastMove`, `inCheck`, `status`, `winner`, `endReason`, `clocks`, `playersConnected`, `spectatorCount`, `drawOfferFrom`, `rematchVotes`)
* `game:move_applied` Confirmación con banderas (`captured`, `isCastle`, `isCheck`, `isPromotion`, `isGameOver`)
* `game:clock_sync` Sincronización autoritativa de relojes
* `room:error` `{ message: string }`

---

## Personalizar Efectos de Sonido (SFX)

Chessinom sintetiza todos los efectos de madera y alertas con la **Web Audio API** sin dependencias externas. Si deseas usar tus propios archivos `.ogg` o `.wav`, colócalos en `client/public/sfx/` (`select`, `move`, `capture`, `castle`, `check`, `flip`, `gameOver`) y cárgalos con `soundManager.loadCustomFiles(...)`. Consulta [client/public/sfx/README.md](client/public/sfx/README.md) para más detalles.

---

## Contribuir

¡Las contribuciones, reportes de bugs y sugerencias son bienvenidos!

1. Haz un *fork* del repositorio.
2. Crea tu rama de cambios: `git checkout -b feat/mi-mejora`.
3. Verifica la compilación sin errores: `npm run build`.
4. Abre un *Pull Request* describiendo claramente el cambio.

---

## Licencia

Distribuido bajo la licencia **MIT**. Consulta el archivo [LICENSE](LICENSE) para más información.
