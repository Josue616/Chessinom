# Chessinom — Hi-Bit Pixel Art 2.5D Multiplayer Chess

Aplicación web de ajedrez multijugador en tiempo real, ligera y sin cuentas, con estética **Hi-Bit Pixel Art 2.5D**, físicas táctiles con Framer Motion y efectos de sonido procedurales en madera (**sin música de fondo**).

## Ejecución Rápida

### Con Docker (Producción en un contenedor único)
```bash
docker compose up --build
```
Disponible en `http://localhost:3000` (Healthcheck en `http://localhost:3000/health`).

### Ejecución Local (Node.js)
```bash
# Instalar dependencias (raíz, servidor y cliente)
npm run install:all

# Modo desarrollo (Express/Socket.IO + Vite HMR)
npm run dev

# Compilar y ejecutar versión unificada de producción en puerto 3000
npm run build
npm start
```
