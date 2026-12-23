# Chessinom — Especificación Técnica y Guía para Agente de Desarrollo

## 1. Visión del Proyecto
**Chessinom** es una aplicación web de ajedrez multijugador en tiempo real, ligera y sin sistema de cuentas, diseñada para jugar entre amigos mediante un enlace o código de sala. Su sello distintivo es una interfaz sumamente pulida con estética **Hi-Bit Pixel Art 2.5D** (sensación de volumen y profundidad sin usar motores 3D), animaciones táctiles (*game feel*) y efectos de sonido limpios (**sin música de fondo**).

---

## 2. Stack Tecnológico Obligatorio
El proyecto debe estructurarse como un monorepo ligero que se compile y sirva desde **un único contenedor Docker** (el backend sirve tanto los WebSockets como los archivos estáticos del frontend en el mismo puerto).

* **Frontend:** Vite + React + TypeScript + Tailwind CSS
* **Animaciones y Física:** Framer Motion (`layoutId`, springs, screen shake)
* **Motor de Ajedrez:** `chess.js` (ejecutado en cliente para vista previa instantánea y en servidor como autoridad única)
* **Backend / Tiempo Real:** Node.js + Express + Socket.IO (TypeScript)
* **Audio (Solo SFX):** Web Audio API o Howler.js (sin música de fondo)
* **Persistencia:** En memoria (RAM) con limpieza automática de salas inactivas (TTL de 45 minutos). No usar base de datos.
* **Despliegue:** Docker (multi-stage `Dockerfile`) + `docker-compose.yml`.

---

## 3. Reglas de Juego y Flujo de Usuario

### 3.1. Reglas Oficiales (FIDE)
* Se aplican estrictamente las reglas oficiales de ajedrez mediante `chess.js`.
* No se permiten jugadas ilegales (mover el rey a una casilla amenazada, mover una pieza clavada, etc.).
* Soporte completo para: enroque corto/largo, captura al paso (*en passant*), promoción de peón (con modal visual para elegir Dama, Torre, Alfil o Caballo), jaque, jaque mate, ahogado y tablas por repetición/insuficiencia de material.

### 3.2. Flujo sin Cuentas (Zero-Friction)
1. **Lobby (`/`):**
   * El usuario puede **Crear Sala** eligiendo su color (`Blancas`, `Negras` o `Aleatorio`) y el control de tiempo (`Sin límite`, `5 min`, `10 min`, `15 min`).
   * También puede **Unirse a una Sala** ingresando un código corto de 4 a 6 caracteres (ej. `K7P9`).
2. **Sala de Espera y Partida (`/room/:roomId`):**
   * Al crear la sala, se muestra un botón prominente de **"Copiar enlace"** y el código de la sala.
   * Cuando el segundo jugador entra por el enlace o código, se le asigna automáticamente el color restante y la partida comienza de inmediato.
   * Si entra un tercer jugador (o más) al mismo enlace, ingresa automáticamente en **modo espectador** (puede ver la partida y el historial, pero no mover piezas).
   * **Reconexión:** Guardar un `playerToken` en `sessionStorage` para que, si un jugador recarga la página, recupere automáticamente su asiento y color.
   * **Revancha:** Al terminar la partida, mostrar un modal elegante con el resultado y un botón de **"Revancha"**. Cuando ambos aceptan, se reinicia el tablero en la misma sala invirtiendo los colores automáticamente.

---

## 4. Dirección de Arte: Hi-Bit Pixel Art 2.5D ("3D sin ser 3D")

El objetivo es lograr una estética tipo indie moderno (32-bit Hi-Bit Pixel Art) con volumen físico, evitando el aspecto plano de un tablero web genérico.

### 4.1. Reglas Visuales Clave
* **Renderizado nítido:** Aplicar `image-rendering: pixelated;` a todos los sprites y texturas pixel art.
* **Resolución Hi-Bit:** Usar sprites de piezas de alta definición pixel art (**32×48 px** o **48×64 px** en formato PNG o SVG pixel-aligned) para que tengan sombreado, luz y detalle sin verse borrosos ni excesivamente minimalistas.
* **Efecto 2.5D por Desborde Vertical (*Overlapping*):**
  * Las casillas del tablero son cuadradas (o ligeramente apaisadas, ej. relación `1 : 0.92` para reforzar la perspectiva cenital inclinada).
  * Las piezas son más altas que su casilla: su base se apoya en la casilla actual y la parte superior sobresale sobre la casilla de arriba.
  * Ordenar el `z-index` dinámicamente según la fila visual (de arriba hacia abajo) para que las piezas en filas inferiores tapen ligeramente la parte superior de las piezas detrás de ellas.
* **Grosor del Tablero:**
  * Dibujar un marco de madera/piedra alrededor del tablero con un **borde inferior visible (canto 3D)** de 12–16 px y una sombra suave proyectada sobre el fondo oscuro de la mesa.
* **Paleta de Colores:**
  * Fondo de mesa oscuro y sobrio (ej. madera profunda o pizarra cálida `#18141c` / `#1e1b24`) para que el tablero sea el protagonista absoluto.
  * Casillas con contraste cómodo para la vista (ej. crema cálido y madera/verde salvia pixelado).

### 4.2. *Game Feel* y Animaciones
* **Selección y Arrastre:** Al hacer clic o arrastrar una pieza, esta se eleva unos píxeles (`translateY(-6px)`), escala muy ligeramente (`1.05`) y proyecta una sombra elíptica separada en el suelo de la casilla.
* **Deslizamiento:** Al mover por clic, la pieza se desliza suavemente hacia su destino con física de resorte (*spring* rápido, ~180–220 ms) y hace un micro-rebote al aterrizar.
* **Impacto:** Al capturar una pieza o dar jaque, aplicar un *screen shake* muy sutil al tablero (`2px`–`3px` durante `120ms`) y partículas simples de polvo/destello pixelado.

---

## 5. Interfaz y Retroalimentación en Partida

* **Indicadores de Movimientos Legales:**
  * Al seleccionar una pieza, mostrar claramente a dónde se puede mover:
    * **Casilla vacía:** Punto/rombo pixelado semitransparente centrado.
    * **Casilla con captura:** Marco o esquinas resaltadas alrededor de la pieza enemiga.
* **Seguimiento Visual:**
  * Resaltar la **última jugada** (casilla de origen y casilla de destino) con un tinte cálido translúcido.
  * Resaltar al **Rey en jaque** con un pulso/brillo rojizo en su casilla.
  * Coordenadas (`a–h`, `1–8`) integradas discretamente en los bordes del tablero (se invierten automáticamente cuando juegas con Negras).
* **Panel Lateral Compacto:**
  * **Relojes** de ambos jugadores (si se eligió modo con tiempo) con alerta visual cuando quedan menos de 30 segundos.
  * **Piezas capturadas** por cada bando + indicador de ventaja material (ej. `+3`).
  * **Historial de movimientos** en notación estándar (SAN), con scroll automático y **navegación clickeable** (permitir hacer clic en jugadas pasadas o usar flechas `←` `→` para inspeccionar el tablero en ese turno, volviendo automáticamente al presente al hacer un movimiento).
  * **Controles rápidos:** Botón de silenciar SFX, girar tablero (solo visual), ofrecer tablas y rendirse (con confirmación).

---

## 6. Diseño de Audio (Solo Efectos de Sonido)
* **Prohibido incluir música de fondo.**
* Implementar un gestor de sonido (`SoundManager`) con soporte para muteo rápido y variación aleatoria de *pitch* (`±5%`) en movimientos normales para evitar fatiga auditiva.
* **Eventos de sonido requeridos:**
  1. `select`: Clic suave de madera al levantar/seleccionar pieza.
  2. `move`: Golpe seco y satisfactorio de pieza sobre madera.
  3. `capture`: Impacto más grave y contundente.
  4. `castle`: Doble golpe rápido de madera.
  5. `check`: Tono corto, limpio y tenso de advertencia.
  6. `gameOver`: Acorde breve y elegante de victoria/derrota.
* *Nota para el agente:* Si no se proveen archivos `.wav`/`.ogg` externos inicialmente, generar los efectos de forma procedural usando **Web Audio API** (sintetizando golpes de madera filtrados y tonos retro limpios) y dejar preparada la ruta `/public/sfx/` para reemplazarlos fácilmente por archivos de audio reales.

---

## 7. Arquitectura del Proyecto

```text
chessinom/
├── Dockerfile
├── docker-compose.yml
├── package.json                 # Scripts raíz (dev, build, start)
├── client/                      # Frontend (Vite + React + TS + Tailwind)
│   ├── public/
│   │   ├── sprites/             # Piezas Hi-Bit Pixel Art (wP, wR, bK, etc.)
│   │   └── sfx/                 # Opcional: archivos .ogg/.wav
│   ├── src/
│   │   ├── components/
│   │   │   ├── Board25D.tsx     # Tablero 2.5D, z-index por fila, drag & click
│   │   │   ├── PieceSprite.tsx  # Render de pieza con sombra y elevación
│   │   │   ├── PromotionModal.tsx
│   │   │   ├── SidePanel.tsx    # Historial, capturas, relojes, controles
│   │   │   ├── Lobby.tsx        # Crear / Unirse a sala
│   │   │   └── GameOverModal.tsx
│   │   ├── hooks/
│   │   │   └── useChessRoom.ts  # Conexión Socket.IO y estado sincronizado
│   │   ├── utils/
│   │   │   ├── soundManager.ts  # SFX (Web Audio API / archivos)
│   │   │   └── material.ts      # Cálculo de capturas y ventaja material
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── index.html
│   └── vite.config.ts
└── server/                      # Backend (Node + Express + Socket.IO)
    ├── src/
    │   ├── index.ts             # Servidor HTTP, Socket.IO y static files
    │   ├── roomManager.ts       # Lógica de salas, TTL, relojes y chess.js
    │   └── types.ts             # Interfaces compartidas
    └── tsconfig.json
```

---

## 8. Contrato de Eventos Socket.IO

### Cliente → Servidor
* `room:create` `{ preferredColor: 'w' | 'b' | 'random', timeControl: number | null }` → Responde con `{ roomId, color, playerToken }`.
* `room:join` `{ roomId: string, playerToken?: string }` → Responde con el estado completo de la sala (`role: 'w' | 'b' | 'spectator'`, `fen`, `history`, `clocks`, `status`, `lastMove`).
* `game:move` `{ roomId: string, from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n' }` → El servidor valida con `chess.js`. Si es válida, actualiza el reloj y emite a toda la sala.
* `game:resign` `{ roomId: string }`
* `game:draw_offer` / `game:draw_accept` `{ roomId: string }`
* `game:rematch_request` `{ roomId: string }`

### Servidor → Cliente
* `room:state` → Envía el snapshot completo del juego (`fen`, `pgn`, `history`, `turn`, `lastMove`, `inCheck`, `status`, `winner`, `clocks`, `playersConnected`, `spectatorCount`).
* `game:move_applied` → Confirma la jugada, incluye flags (`captured`, `isCastle`, `isCheck`, `isGameOver`) para disparar el SFX y *screen shake* exactos.
* `game:clock_sync` → Sincronización periódica del tiempo restante desde el servidor (el servidor es la única autoridad del reloj).
* `room:error` `{ message: string }`

---

## 9. Despliegue en Docker (Requisito Obligatorio)

El proyecto debe incluir un `Dockerfile` multi-stage optimizado para producción y un `docker-compose.yml` listo para levantar con un solo comando.

### 9.1. Requisitos del `Dockerfile`
1. **Stage 1 (`builder`):** Imagen `node:20-alpine`. Instala dependencias del cliente y servidor, compila el frontend de Vite (`client/dist`) y compila TypeScript del servidor (`server/dist`).
2. **Stage 2 (`runner`):** Imagen `node:20-alpine`. Copia únicamente `server/dist`, `client/dist` y las dependencias de producción del servidor (`npm ci --omit=dev`).
3. **Configuración:**
   * Exponer el puerto `3000` (configurable vía variable de entorno `PORT`).
   * Express debe servir `client/dist` como archivos estáticos y redirigir cualquier ruta desconocida (`*`) a `client/dist/index.html` para soportar el enrutamiento SPA (`/room/:roomId`).
   * Incluir un endpoint `/health` que devuelva `200 OK` para healthchecks de Docker.

### 9.2. `docker-compose.yml` Esperado
```yaml
services:
  chessinom:
    build: .
    container_name: chessinom
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PORT=3000
```

---

## 10. Plan de Ejecución Sugerido para el Agente
1. **Inicializar monorepo** con `client/` y `server/`, configurando TypeScript, Tailwind CSS y los scripts de desarrollo/build.
2. **Construir el Backend (`server/`):** Implementar `RoomManager` con `chess.js`, manejo de relojes en servidor, reconexión por token, modo espectador y limpieza de salas inactivas.
3. **Crear Assets Pixel Art 2.5D:** Generar un set completo y coherente de piezas Hi-Bit Pixel Art (SVG nítidos estilo pixel art 32×48 con sombreado y base 2.5D) para blancas y negras, más las texturas del tablero.
4. **Construir el Frontend (`client/`):**
   * Implementar `Board25D` con soporte para clic-y-clic y drag-and-drop, indicadores de movimientos legales, resaltado de última jugada/jaque y `z-index` por fila.
   * Integrar `SoundManager` (solo SFX, sin música).
   * Implementar `Lobby`, `SidePanel` (historial navegable, capturas, ventaja material, relojes) y modales de promoción/fin de partida/revancha.
5. **Empaquetar en Docker:** Crear `Dockerfile` multi-stage, `.dockerignore` y `docker-compose.yml`, verificando que `docker compose up --build` levante la aplicación completa y funcional en `http://localhost:3000`.