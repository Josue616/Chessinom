"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RoomManager = void 0;
const crypto_1 = __importDefault(require("crypto"));
const chess_js_1 = require("chess.js");
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 45 * 60 * 1000; // 45 minutes
function normalizeTimeControlMs(timeControl) {
    if (timeControl === null || timeControl === undefined || timeControl <= 0) {
        return null;
    }
    if (timeControl <= 60) {
        return Math.round(timeControl * 60 * 1000);
    }
    if (timeControl < 10000) {
        return Math.round(timeControl * 1000);
    }
    return Math.round(timeControl);
}
class RoomManager {
    rooms = new Map();
    socketRooms = new Map();
    generateRoomCode(length = 4) {
        for (let attempt = 0; attempt < 50; attempt++) {
            const len = attempt > 25 ? 5 : length;
            let code = '';
            const bytes = crypto_1.default.randomBytes(len);
            for (let i = 0; i < len; i++) {
                code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
            }
            if (!this.rooms.has(code)) {
                return code;
            }
        }
        return crypto_1.default.randomBytes(3).toString('hex').toUpperCase();
    }
    trackSocketRoom(socketId, roomId) {
        let set = this.socketRooms.get(socketId);
        if (!set) {
            set = new Set();
            this.socketRooms.set(socketId, set);
        }
        set.add(roomId);
    }
    getRoom(roomId) {
        return this.rooms.get(roomId.trim().toUpperCase());
    }
    getActiveRooms() {
        return this.rooms.values();
    }
    createRoom(socketId, preferredColor = 'random', timeControl = null) {
        const roomId = this.generateRoomCode(4);
        const color = preferredColor === 'random'
            ? Math.random() < 0.5
                ? 'w'
                : 'b'
            : preferredColor === 'b'
                ? 'b'
                : 'w';
        const playerToken = crypto_1.default.randomUUID();
        const initialTimeMs = normalizeTimeControlMs(timeControl);
        const now = Date.now();
        const seatedPlayer = {
            token: playerToken,
            socketIds: new Set([socketId]),
        };
        const room = {
            roomId,
            chess: new chess_js_1.Chess(),
            history: [],
            status: 'waiting',
            winner: null,
            endReason: null,
            initialTimeMs,
            clocks: {
                w: initialTimeMs,
                b: initialTimeMs,
            },
            lastTickAt: null,
            players: {
                w: color === 'w' ? seatedPlayer : null,
                b: color === 'b' ? seatedPlayer : null,
            },
            spectators: new Set(),
            drawOfferFrom: null,
            rematchVotes: new Set(),
            createdAt: now,
            lastActivityAt: now,
        };
        this.rooms.set(roomId, room);
        this.trackSocketRoom(socketId, roomId);
        return {
            roomId,
            color,
            playerToken,
            state: this.getSnapshot(room, now),
        };
    }
    joinRoom(socketId, rawRoomId, existingToken) {
        const roomId = rawRoomId.trim().toUpperCase();
        const room = this.rooms.get(roomId);
        if (!room) {
            return null;
        }
        const now = Date.now();
        room.lastActivityAt = now;
        // Remove socket from previous role in this room if re-joining
        room.players.w?.socketIds.delete(socketId);
        room.players.b?.socketIds.delete(socketId);
        room.spectators.delete(socketId);
        let role;
        let playerToken;
        let startedNow = false;
        if (existingToken && room.players.w?.token === existingToken) {
            room.players.w.socketIds.add(socketId);
            role = 'w';
            playerToken = existingToken;
        }
        else if (existingToken && room.players.b?.token === existingToken) {
            room.players.b.socketIds.add(socketId);
            role = 'b';
            playerToken = existingToken;
        }
        else if (!room.players.w) {
            playerToken = crypto_1.default.randomUUID();
            room.players.w = {
                token: playerToken,
                socketIds: new Set([socketId]),
            };
            role = 'w';
        }
        else if (!room.players.b) {
            playerToken = crypto_1.default.randomUUID();
            room.players.b = {
                token: playerToken,
                socketIds: new Set([socketId]),
            };
            role = 'b';
        }
        else {
            room.spectators.add(socketId);
            role = 'spectator';
        }
        if (room.status === 'waiting' && room.players.w && room.players.b) {
            room.status = 'playing';
            // Do not tick clocks until White plays the opening move (prevents unfair timeouts while sharing links or switching tabs)
            room.lastTickAt = null;
            startedNow = true;
        }
        this.trackSocketRoom(socketId, roomId);
        return {
            room,
            role,
            playerToken,
            state: this.getSnapshot(room, now),
            startedNow,
        };
    }
    getPlayerRoleBySocket(room, socketId) {
        if (room.players.w?.socketIds.has(socketId))
            return 'w';
        if (room.players.b?.socketIds.has(socketId))
            return 'b';
        if (room.spectators.has(socketId))
            return 'spectator';
        return null;
    }
    getLiveClocks(room, now = Date.now()) {
        if (room.initialTimeMs === null || room.clocks.w === null || room.clocks.b === null) {
            return { w: null, b: null, initialMs: null };
        }
        let w = room.clocks.w;
        let b = room.clocks.b;
        if (room.status === 'playing' && room.lastTickAt !== null) {
            const elapsed = Math.max(0, now - room.lastTickAt);
            const turn = room.chess.turn();
            if (turn === 'w') {
                w = Math.max(0, w - elapsed);
            }
            else {
                b = Math.max(0, b - elapsed);
            }
        }
        return {
            w,
            b,
            initialMs: room.initialTimeMs,
        };
    }
    commitClockElapsed(room, now = Date.now()) {
        if (room.status !== 'playing' ||
            room.initialTimeMs === null ||
            room.clocks.w === null ||
            room.clocks.b === null ||
            room.lastTickAt === null) {
            return false;
        }
        const elapsed = Math.max(0, now - room.lastTickAt);
        const turn = room.chess.turn();
        room.clocks[turn] = Math.max(0, (room.clocks[turn] ?? 0) - elapsed);
        room.lastTickAt = now;
        if (room.clocks[turn] === 0) {
            room.status = 'finished';
            room.endReason = 'timeout';
            room.winner = turn === 'w' ? 'b' : 'w';
            room.drawOfferFrom = null;
            room.lastTickAt = null;
            return true;
        }
        return false;
    }
    applyMove(socketId, rawRoomId, from, to, promotion) {
        const room = this.getRoom(rawRoomId);
        if (!room) {
            return { ok: false, error: 'Sala no encontrada.' };
        }
        if (room.status !== 'playing') {
            return {
                ok: false,
                error: room.status === 'waiting' ? 'Esperando al segundo jugador.' : 'La partida ya ha terminado.',
                state: this.getSnapshot(room),
            };
        }
        const role = this.getPlayerRoleBySocket(room, socketId);
        if (role !== 'w' && role !== 'b') {
            return { ok: false, error: 'Los espectadores no pueden mover piezas.', state: this.getSnapshot(room) };
        }
        const turn = room.chess.turn();
        if (role !== turn) {
            return { ok: false, error: 'No es tu turno.', state: this.getSnapshot(room) };
        }
        const now = Date.now();
        room.lastActivityAt = now;
        // Commit elapsed clock first to detect flag fall before the move arrived
        const timedOut = this.commitClockElapsed(room, now);
        if (timedOut) {
            return {
                ok: false,
                error: 'Se agotó tu tiempo.',
                timedOut: true,
                state: this.getSnapshot(room, now),
            };
        }
        let moveResult;
        try {
            moveResult = room.chess.move(promotion ? { from, to, promotion } : { from, to });
        }
        catch {
            return {
                ok: false,
                error: 'Movimiento ilegal.',
                state: this.getSnapshot(room, now),
            };
        }
        if (!moveResult) {
            return {
                ok: false,
                error: 'Movimiento ilegal.',
                state: this.getSnapshot(room, now),
            };
        }
        room.drawOfferFrom = null;
        room.lastTickAt = now;
        const moveRecord = {
            ply: room.history.length + 1,
            san: moveResult.san,
            from: moveResult.from,
            to: moveResult.to,
            color: moveResult.color,
            piece: moveResult.piece,
            captured: moveResult.captured,
            promotion: moveResult.promotion,
            flags: moveResult.flags,
            fenAfter: room.chess.fen(),
        };
        room.history.push(moveRecord);
        const isCheck = room.chess.inCheck();
        const isCastle = moveResult.flags.includes('k') || moveResult.flags.includes('q');
        const isPromotion = Boolean(moveResult.promotion);
        if (room.chess.isGameOver()) {
            room.status = 'finished';
            room.lastTickAt = null;
            if (room.chess.isCheckmate()) {
                room.endReason = 'checkmate';
                room.winner = moveResult.color;
            }
            else if (room.chess.isStalemate()) {
                room.endReason = 'stalemate';
                room.winner = 'draw';
            }
            else if (room.chess.isThreefoldRepetition()) {
                room.endReason = 'repetition';
                room.winner = 'draw';
            }
            else if (room.chess.isInsufficientMaterial()) {
                room.endReason = 'insufficient_material';
                room.winner = 'draw';
            }
            else {
                room.endReason = 'fifty_move_rule';
                room.winner = 'draw';
            }
        }
        const state = this.getSnapshot(room, now);
        const moveApplied = {
            move: moveRecord,
            captured: Boolean(moveResult.captured),
            capturedPiece: moveResult.captured,
            isCastle,
            isCheck,
            isPromotion,
            isGameOver: room.status === 'finished',
            fen: state.fen,
        };
        return { ok: true, state, moveApplied };
    }
    resign(socketId, rawRoomId) {
        const room = this.getRoom(rawRoomId);
        if (!room || room.status !== 'playing')
            return null;
        const role = this.getPlayerRoleBySocket(room, socketId);
        if (role !== 'w' && role !== 'b')
            return null;
        const now = Date.now();
        this.commitClockElapsed(room, now);
        if (room.status === 'playing') {
            room.status = 'finished';
            room.endReason = 'resignation';
            room.winner = role === 'w' ? 'b' : 'w';
            room.drawOfferFrom = null;
            room.lastTickAt = null;
        }
        room.lastActivityAt = now;
        return this.getSnapshot(room, now);
    }
    offerDraw(socketId, rawRoomId) {
        const room = this.getRoom(rawRoomId);
        if (!room || room.status !== 'playing')
            return null;
        const role = this.getPlayerRoleBySocket(room, socketId);
        if (role !== 'w' && role !== 'b')
            return null;
        const now = Date.now();
        room.lastActivityAt = now;
        const opponent = role === 'w' ? 'b' : 'w';
        if (room.drawOfferFrom === opponent) {
            // Mutual draw offer -> accept automatically
            this.commitClockElapsed(room, now);
            if (room.status === 'playing') {
                room.status = 'finished';
                room.endReason = 'agreement';
                room.winner = 'draw';
                room.drawOfferFrom = null;
                room.lastTickAt = null;
            }
            return { state: this.getSnapshot(room, now), accepted: true };
        }
        room.drawOfferFrom = role;
        return { state: this.getSnapshot(room, now), accepted: false };
    }
    acceptDraw(socketId, rawRoomId) {
        const room = this.getRoom(rawRoomId);
        if (!room || room.status !== 'playing' || !room.drawOfferFrom)
            return null;
        const role = this.getPlayerRoleBySocket(room, socketId);
        if ((role !== 'w' && role !== 'b') || role === room.drawOfferFrom)
            return null;
        const now = Date.now();
        this.commitClockElapsed(room, now);
        if (room.status === 'playing') {
            room.status = 'finished';
            room.endReason = 'agreement';
            room.winner = 'draw';
            room.drawOfferFrom = null;
            room.lastTickAt = null;
        }
        room.lastActivityAt = now;
        return this.getSnapshot(room, now);
    }
    declineDraw(socketId, rawRoomId) {
        const room = this.getRoom(rawRoomId);
        if (!room || room.status !== 'playing' || !room.drawOfferFrom)
            return null;
        const role = this.getPlayerRoleBySocket(room, socketId);
        if ((role !== 'w' && role !== 'b') || role === room.drawOfferFrom)
            return null;
        const now = Date.now();
        room.drawOfferFrom = null;
        room.lastActivityAt = now;
        return this.getSnapshot(room, now);
    }
    requestRematch(socketId, rawRoomId) {
        const room = this.getRoom(rawRoomId);
        if (!room || room.status !== 'finished')
            return null;
        const role = this.getPlayerRoleBySocket(room, socketId);
        if (role !== 'w' && role !== 'b')
            return null;
        const now = Date.now();
        room.lastActivityAt = now;
        room.rematchVotes.add(role);
        let restarted = false;
        if (room.rematchVotes.has('w') && room.rematchVotes.has('b') && room.players.w && room.players.b) {
            // Swap player colors automatically!
            const prevWhite = room.players.w;
            room.players.w = room.players.b;
            room.players.b = prevWhite;
            room.chess = new chess_js_1.Chess();
            room.history = [];
            room.status = 'playing';
            room.winner = null;
            room.endReason = null;
            room.clocks = {
                w: room.initialTimeMs,
                b: room.initialTimeMs,
            };
            room.lastTickAt = null;
            room.drawOfferFrom = null;
            room.rematchVotes.clear();
            restarted = true;
        }
        return {
            room,
            state: this.getSnapshot(room, now),
            restarted,
        };
    }
    tickClocks(now = Date.now()) {
        const timedOutRooms = [];
        const activeTimedRooms = [];
        for (const room of this.rooms.values()) {
            if (room.status === 'playing' && room.initialTimeMs !== null && room.lastTickAt !== null) {
                const live = this.getLiveClocks(room, now);
                const turn = room.chess.turn();
                if (live[turn] !== null && live[turn] <= 0) {
                    this.commitClockElapsed(room, now);
                    room.lastActivityAt = now;
                    timedOutRooms.push(room);
                }
                else {
                    activeTimedRooms.push(room);
                }
            }
        }
        return { timedOutRooms, activeTimedRooms };
    }
    handleDisconnect(socketId) {
        const roomIds = this.socketRooms.get(socketId);
        if (!roomIds)
            return [];
        const affected = [];
        for (const roomId of roomIds) {
            const room = this.rooms.get(roomId);
            if (!room)
                continue;
            const removedW = room.players.w?.socketIds.delete(socketId) ?? false;
            const removedB = room.players.b?.socketIds.delete(socketId) ?? false;
            const removedSpec = room.spectators.delete(socketId);
            if (removedW || removedB || removedSpec) {
                affected.push(room);
            }
        }
        this.socketRooms.delete(socketId);
        return affected;
    }
    cleanupInactiveRooms(now = Date.now()) {
        let removed = 0;
        for (const [roomId, room] of this.rooms.entries()) {
            const anyConnected = (room.players.w?.socketIds.size ?? 0) > 0 ||
                (room.players.b?.socketIds.size ?? 0) > 0 ||
                room.spectators.size > 0;
            // Refresh activity if players are actively playing, otherwise enforce 45m TTL
            if (!anyConnected && now - room.lastActivityAt > ROOM_TTL_MS) {
                this.rooms.delete(roomId);
                removed++;
            }
            else if (now - room.lastActivityAt > ROOM_TTL_MS * 2) {
                // Hard safety ceiling for completely idle tabs left open for 90+ mins
                this.rooms.delete(roomId);
                removed++;
            }
        }
        return removed;
    }
    getSnapshot(room, now = Date.now()) {
        const lastRecord = room.history.length > 0 ? room.history[room.history.length - 1] : null;
        return {
            roomId: room.roomId,
            fen: room.chess.fen(),
            pgn: room.chess.pgn(),
            history: room.history,
            turn: room.chess.turn(),
            lastMove: lastRecord ? { from: lastRecord.from, to: lastRecord.to } : null,
            inCheck: room.chess.inCheck(),
            status: room.status,
            winner: room.winner,
            endReason: room.endReason,
            clocks: this.getLiveClocks(room, now),
            playersConnected: {
                w: (room.players.w?.socketIds.size ?? 0) > 0,
                b: (room.players.b?.socketIds.size ?? 0) > 0,
            },
            seatsFilled: {
                w: room.players.w !== null,
                b: room.players.b !== null,
            },
            spectatorCount: room.spectators.size,
            drawOfferFrom: room.drawOfferFrom,
            rematchVotes: Array.from(room.rematchVotes),
        };
    }
}
exports.RoomManager = RoomManager;
