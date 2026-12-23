# Chessinom Custom SFX Directory

Chessinom synthesizes clean, tactile wooden & retro sound effects out of the box using the **Web Audio API** (zero background music, ±5% pitch variation on moves).

To replace any sound effect with custom `.ogg` or `.wav` files:
1. Drop any of the following files into this folder (`client/public/sfx/`):
   - `select.ogg` (or `.wav`)
   - `move.ogg` (or `.wav`)
   - `capture.ogg` (or `.wav`)
   - `castle.ogg` (or `.wav`)
   - `check.ogg` (or `.wav`)
   - `gameOver.ogg` (or `.wav`)
2. Set `"useCustomFiles": true` in `sfx-config.json` (if used) or call `soundManager.loadCustomFiles(['move', 'capture'])`.
