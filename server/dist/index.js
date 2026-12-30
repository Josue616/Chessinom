"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const http_1 = __importDefault(require("http"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const socket_io_1 = require("socket.io");
const roomManager_1 = require("./roomManager");
const PORT = Number(process.env.PORT) || 3000;
const app = (0, express_1.default)();
app.use((0, cors_1.default)());
app.use(express_1.default.json());
const roomManager = new roomManager_1.RoomManager();
// Healthcheck endpoint for Docker & monitoring
app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok', uptime: process.uptime() });
});
// Serve compiled Vite frontend in production / unified mode
const clientDistPath = path_1.default.resolve(__dirname, '../../client/dist');
if (fs_1.default.existsSync(clientDistPath)) {
    app.use(express_1.default.static(clientDistPath));
    app.get('*', (_req, res) => {
        res.sendFile(path_1.default.join(clientDistPath, 'index.html'));
    });
}
const httpServer = http_1.default.createServer(app);
const io = new socket_io_1.Server(httpServer, {
    pingInterval: 25000,
    pingTimeout: 60000,
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
    },
});
io.on('connection', (socket) => {
    socket.on('room:create', (payload, callback) => {
        try {
            const preferredColor = payload?.preferredColor ?? 'random';
            const timeControl = payload?.timeControl ?? null;
            const created = roomManager.createRoom(socket.id, preferredColor, timeControl);
            socket.join(created.roomId);
            const response = {
                ok: true,
                roomId: created.roomId,
                color: created.color,
                playerToken: created.playerToken,
                state: created.state,
            };
            if (typeof callback === 'function') {
                callback(response);
            }
            socket.emit('room:created', response);
            socket.emit('room:state', created.state);
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : 'Error al crear la sala.';
            socket.emit('room:error', { message: msg });
            if (typeof callback === 'function')
                callback({ ok: false, message: msg });
        }
    });
    socket.on('room:join', (payload, callback) => {
        const roomId = payload?.roomId?.trim().toUpperCase();
        if (!roomId) {
            const msg = 'Código de sala inválido.';
            socket.emit('room:error', { message: msg });
            if (typeof callback === 'function')
                callback({ ok: false, message: msg });
            return;
        }
        const joined = roomManager.joinRoom(socket.id, roomId, payload?.playerToken);
        if (!joined) {
            const msg = 'La sala no existe o ha expirado.';
            socket.emit('room:error', { message: msg });
            if (typeof callback === 'function')
                callback({ ok: false, message: msg });
            return;
        }
        socket.join(joined.room.roomId);
        const response = {
            ok: true,
            roomId: joined.room.roomId,
            role: joined.role,
            playerToken: joined.playerToken,
            state: joined.state,
        };
        if (typeof callback === 'function') {
            callback(response);
        }
        socket.emit('room:role', { role: joined.role, playerToken: joined.playerToken });
        io.to(joined.room.roomId).emit('room:state', joined.state);
    });
    socket.on('game:move', (payload, callback) => {
        if (!payload?.roomId || !payload?.from || !payload?.to) {
            socket.emit('room:error', { message: 'Datos de movimiento incompletos.' });
            return;
        }
        const result = roomManager.applyMove(socket.id, payload.roomId, payload.from, payload.to, payload.promotion);
        if (!result.ok) {
            socket.emit('room:error', { message: result.error });
            if (result.timedOut && result.state) {
                io.to(result.state.roomId).emit('room:state', result.state);
            }
            else if (result.state) {
                socket.emit('room:state', result.state);
            }
            if (typeof callback === 'function')
                callback({ ok: false, message: result.error });
            return;
        }
        io.to(result.state.roomId).emit('game:move_applied', result.moveApplied);
        io.to(result.state.roomId).emit('room:state', result.state);
        if (typeof callback === 'function')
            callback({ ok: true, moveApplied: result.moveApplied });
    });
    socket.on('game:resign', (payload) => {
        if (!payload?.roomId)
            return;
        const state = roomManager.resign(socket.id, payload.roomId);
        if (state) {
            io.to(state.roomId).emit('room:state', state);
        }
    });
    socket.on('game:draw_offer', (payload) => {
        if (!payload?.roomId)
            return;
        const res = roomManager.offerDraw(socket.id, payload.roomId);
        if (res) {
            io.to(res.state.roomId).emit('room:state', res.state);
        }
    });
    socket.on('game:draw_accept', (payload) => {
        if (!payload?.roomId)
            return;
        const state = roomManager.acceptDraw(socket.id, payload.roomId);
        if (state) {
            io.to(state.roomId).emit('room:state', state);
        }
    });
    socket.on('game:draw_decline', (payload) => {
        if (!payload?.roomId)
            return;
        const state = roomManager.declineDraw(socket.id, payload.roomId);
        if (state) {
            io.to(state.roomId).emit('room:state', state);
        }
    });
    socket.on('game:rematch_request', (payload) => {
        if (!payload?.roomId)
            return;
        const res = roomManager.requestRematch(socket.id, payload.roomId);
        if (!res)
            return;
        if (res.restarted) {
            // Notify each seated player's connected sockets of their swapped color
            if (res.room.players.w) {
                for (const sid of res.room.players.w.socketIds) {
                    io.to(sid).emit('room:role', {
                        role: 'w',
                        playerToken: res.room.players.w.token,
                    });
                }
            }
            if (res.room.players.b) {
                for (const sid of res.room.players.b.socketIds) {
                    io.to(sid).emit('room:role', {
                        role: 'b',
                        playerToken: res.room.players.b.token,
                    });
                }
            }
        }
        io.to(res.state.roomId).emit('room:state', res.state);
    });
    socket.on('disconnect', () => {
        const affectedRooms = roomManager.handleDisconnect(socket.id);
        for (const room of affectedRooms) {
            io.to(room.roomId).emit('room:state', roomManager.getSnapshot(room));
        }
    });
});
// Central clock authority loop (checks timeouts every 250ms, broadcasts sync every 1000ms)
let tickCounter = 0;
const clockInterval = setInterval(() => {
    tickCounter = (tickCounter + 1) % 4;
    const now = Date.now();
    const { timedOutRooms, activeTimedRooms } = roomManager.tickClocks(now);
    for (const room of timedOutRooms) {
        io.to(room.roomId).emit('room:state', roomManager.getSnapshot(room, now));
    }
    if (tickCounter === 0) {
        for (const room of activeTimedRooms) {
            io.to(room.roomId).emit('game:clock_sync', {
                roomId: room.roomId,
                clocks: roomManager.getLiveClocks(room, now),
                turn: room.chess.turn(),
                serverTime: now,
            });
        }
    }
}, 250);
clockInterval.unref();
// TTL Cleanup every 60 seconds (45 minutes inactivity TTL)
const cleanupInterval = setInterval(() => {
    roomManager.cleanupInactiveRooms();
}, 60 * 1000);
cleanupInterval.unref();
httpServer.listen(PORT, () => {
    console.log(`[Chessinom] Server listening on http://localhost:${PORT}`);
});
