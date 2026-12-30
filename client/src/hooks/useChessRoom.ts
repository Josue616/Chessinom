import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { Chess } from 'chess.js';
import {
  ClockState,
  MoveAppliedPayload,
  MoveRecord,
  PlayerRole,
  PreferredColor,
  PromotionPiece,
  RoomStateSnapshot,
} from '../types';
import { soundManager } from '../utils/soundManager';

const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export interface ImpactEffect {
  id: number;
  square: string;
  kind: 'capture' | 'check';
}

function getTokenKey(roomId: string): string {
  return `chessinom_token_${roomId.toUpperCase()}`;
}

function triggerMoveSfx(flags: {
  captured: boolean;
  isCastle: boolean;
  isCheck: boolean;
  isGameOver: boolean;
}) {
  const isHidden = typeof document !== 'undefined' && document.hidden;

  if (flags.isGameOver) {
    if (isHidden) {
      soundManager.play('gameOver');
    } else {
      if (flags.captured) soundManager.play('capture');
      else soundManager.play('move');
      setTimeout(() => soundManager.play('gameOver'), 110);
    }
    return;
  }
  if (flags.isCheck) {
    if (isHidden) {
      soundManager.play('check');
    } else {
      if (flags.captured) soundManager.play('capture');
      else soundManager.play('move');
      setTimeout(() => soundManager.play('check'), 55);
    }
    return;
  }
  if (flags.isCastle) {
    soundManager.play('castle');
    return;
  }
  if (flags.captured) {
    soundManager.play('capture');
    return;
  }
  soundManager.play('move');
}

export function useChessRoom(activeRoomId: string | null, onNavigate: (path: string) => void) {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [roomState, setRoomState] = useState<RoomStateSnapshot | null>(null);
  const [role, setRole] = useState<PlayerRole>('spectator');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [creating, setCreating] = useState(false);
  const [viewPly, setViewPly] = useState<number | null>(null);
  const [boardFlippedManual, setBoardFlippedManual] = useState(false);
  const [impact, setImpact] = useState<ImpactEffect | null>(null);

  // Clock sync anchors
  const clockAnchorRef = useRef<{
    clocks: ClockState;
    turn: 'w' | 'b';
    status: string;
    anchoredAt: number;
  }>({
    clocks: { w: null, b: null, initialMs: null },
    turn: 'w',
    status: 'waiting',
    anchoredAt: Date.now(),
  });
  const [displayClocks, setDisplayClocks] = useState<ClockState>({
    w: null,
    b: null,
    initialMs: null,
  });

  // Dedup optimistic SFX / gameOver SFX
  const optimisticPlyRef = useRef<number>(-1);
  const prevStatusRef = useRef<string | null>(null);
  const prevHistoryLenRef = useRef<number>(0);
  const impactIdRef = useRef<number>(1);

  const fireImpact = useCallback((square: string, kind: 'capture' | 'check') => {
    impactIdRef.current += 1;
    setImpact({ id: impactIdRef.current, square, kind });
  }, []);

  // Initialize persistent Socket.IO connection
  useEffect(() => {
    const socket = io({
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:role', (payload: { role: PlayerRole; playerToken?: string }) => {
      setRole(payload.role);
      // Reset manual flip when color swaps on rematch so player sees their new side naturally
      setBoardFlippedManual(false);
    });

    socket.on('room:state', (snapshot: RoomStateSnapshot) => {
      setJoining(false);
      setErrorMsg(null);

      // Alert player with subtle wood tap when opponent joins the room (especially helpful if waiting in another tab)
      if (prevStatusRef.current === 'waiting' && snapshot.status === 'playing') {
        soundManager.play('move');
      }

      // Play gameOver sound when game ends without a move (resignation, timeout, draw accepted)
      if (
        prevStatusRef.current === 'playing' &&
        snapshot.status === 'finished' &&
        snapshot.endReason &&
        ['resignation', 'agreement', 'timeout'].includes(snapshot.endReason)
      ) {
        soundManager.play('gameOver');
      }

      // Reset history view to live present when new move arrives or rematch restarts
      if (snapshot.history.length !== prevHistoryLenRef.current) {
        setViewPly(null);
      }

      prevStatusRef.current = snapshot.status;
      prevHistoryLenRef.current = snapshot.history.length;

      clockAnchorRef.current = {
        clocks: snapshot.clocks,
        turn: snapshot.turn,
        status: snapshot.status,
        anchoredAt: Date.now(),
      };
      setDisplayClocks(snapshot.clocks);
      setRoomState(snapshot);
    });

    socket.on('game:move_applied', (payload: MoveAppliedPayload) => {
      if (payload.move.ply === optimisticPlyRef.current) {
        // Already played optimistically on local client
        return;
      }
      triggerMoveSfx({
        captured: payload.captured,
        isCastle: payload.isCastle,
        isCheck: payload.isCheck,
        isGameOver: payload.isGameOver,
      });
      if (payload.isCheck) {
        fireImpact(payload.move.to, 'check');
      } else if (payload.captured) {
        fireImpact(payload.move.to, 'capture');
      }
    });

    socket.on(
      'game:clock_sync',
      (payload: { roomId: string; clocks: ClockState; turn: 'w' | 'b' }) => {
        clockAnchorRef.current = {
          clocks: payload.clocks,
          turn: payload.turn,
          status: 'playing',
          anchoredAt: Date.now(),
        };
        setDisplayClocks(payload.clocks);
      }
    );

    socket.on('room:error', (payload: { message: string }) => {
      setJoining(false);
      setCreating(false);
      setErrorMsg(payload.message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [fireImpact]);

  // Auto-join (or rejoin on reconnect/reload) whenever activeRoomId or socket connection changes
  useEffect(() => {
    const socket = socketRef.current;
    if (!activeRoomId) {
      setRoomState(null);
      setErrorMsg(null);
      setViewPly(null);
      prevStatusRef.current = null;
      prevHistoryLenRef.current = 0;
      return;
    }
    if (!socket || !connected) return;

    const normalized = activeRoomId.trim().toUpperCase();
    let savedToken: string | undefined;
    try {
      savedToken = window.sessionStorage.getItem(getTokenKey(normalized)) ?? undefined;
    } catch {
      savedToken = undefined;
    }

    setJoining(true);
    socket.emit(
      'room:join',
      { roomId: normalized, playerToken: savedToken },
      (res: {
        ok: boolean;
        roomId?: string;
        role?: PlayerRole;
        playerToken?: string;
        state?: RoomStateSnapshot;
        message?: string;
      }) => {
        setJoining(false);
        if (!res?.ok) {
          setErrorMsg(res?.message ?? 'No se pudo unir a la sala.');
          return;
        }
        if (res.roomId && res.playerToken) {
          try {
            window.sessionStorage.setItem(getTokenKey(res.roomId), res.playerToken);
          } catch {
            // ignore sessionStorage error
          }
        }
        if (res.role) setRole(res.role);
        if (res.state) {
          prevStatusRef.current = res.state.status;
          prevHistoryLenRef.current = res.state.history.length;
          clockAnchorRef.current = {
            clocks: res.state.clocks,
            turn: res.state.turn,
            status: res.state.status,
            anchoredAt: Date.now(),
          };
          setDisplayClocks(res.state.clocks);
          setRoomState(res.state);
        }
      }
    );
  }, [activeRoomId, connected]);

  // Re-sync room & clocks immediately when returning from a background tab or regaining network
  useEffect(() => {
    if (!activeRoomId) return;
    const normalized = activeRoomId.trim().toUpperCase();

    const syncNow = () => {
      if (document.visibilityState === 'hidden') return;
      const socket = socketRef.current;
      if (!socket) return;

      if (!socket.connected) {
        socket.connect();
        return;
      }

      let savedToken: string | undefined;
      try {
        savedToken = window.sessionStorage.getItem(getTokenKey(normalized)) ?? undefined;
      } catch {
        savedToken = undefined;
      }

      socket.emit('room:join', { roomId: normalized, playerToken: savedToken });
    };

    document.addEventListener('visibilitychange', syncNow);
    window.addEventListener('online', syncNow);
    return () => {
      document.removeEventListener('visibilitychange', syncNow);
      window.removeEventListener('online', syncNow);
    };
  }, [activeRoomId]);

  // Smooth local clock interpolation synced against server anchor (starts ticking after opening move)
  useEffect(() => {
    if (
      !roomState ||
      roomState.status !== 'playing' ||
      roomState.clocks.initialMs === null ||
      roomState.history.length === 0
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      const anchor = clockAnchorRef.current;
      if (
        anchor.status !== 'playing' ||
        anchor.clocks.w === null ||
        anchor.clocks.b === null
      ) {
        return;
      }
      const elapsed = Math.max(0, Date.now() - anchor.anchoredAt);
      setDisplayClocks({
        initialMs: anchor.clocks.initialMs,
        w: anchor.turn === 'w' ? Math.max(0, anchor.clocks.w - elapsed) : anchor.clocks.w,
        b: anchor.turn === 'b' ? Math.max(0, anchor.clocks.b - elapsed) : anchor.clocks.b,
      });
    }, 100);

    return () => window.clearInterval(interval);
  }, [roomState?.status, roomState?.clocks.initialMs, roomState?.history.length]);

  const createRoom = useCallback(
    (preferredColor: PreferredColor, timeControl: number | null) => {
      const socket = socketRef.current;
      if (!socket) return;
      setCreating(true);
      setErrorMsg(null);

      socket.emit(
        'room:create',
        { preferredColor, timeControl },
        (res: {
          ok: boolean;
          roomId?: string;
          color?: 'w' | 'b';
          playerToken?: string;
          state?: RoomStateSnapshot;
          message?: string;
        }) => {
          setCreating(false);
          if (!res?.ok || !res.roomId) {
            setErrorMsg(res?.message ?? 'No se pudo crear la sala.');
            return;
          }
          if (res.playerToken) {
            try {
              window.sessionStorage.setItem(getTokenKey(res.roomId), res.playerToken);
            } catch {
              // ignore
            }
          }
          if (res.color) setRole(res.color);
          if (res.state) {
            prevStatusRef.current = res.state.status;
            prevHistoryLenRef.current = res.state.history.length;
            setRoomState(res.state);
            setDisplayClocks(res.state.clocks);
          }
          setBoardFlippedManual(false);
          onNavigate(`/room/${res.roomId}`);
        }
      );
    },
    [onNavigate]
  );

  const makeMove = useCallback(
    (from: string, to: string, promotion?: PromotionPiece): boolean => {
      const socket = socketRef.current;
      if (!socket || !roomState) return false;
      if (roomState.status !== 'playing') return false;
      if (role !== 'w' && role !== 'b') return false;
      if (roomState.turn !== role) return false;

      // Always return to present when making a move
      setViewPly(null);

      // Client-side chess.js instant validation & optimistic preview
      const tempChess = new Chess(roomState.fen);
      let moveResult;
      try {
        moveResult = tempChess.move(promotion ? { from, to, promotion } : { from, to });
      } catch {
        return false;
      }
      if (!moveResult) return false;

      const nextPly = roomState.history.length + 1;
      optimisticPlyRef.current = nextPly;

      const isCheck = tempChess.inCheck();
      const isCastle = moveResult.flags.includes('k') || moveResult.flags.includes('q');
      const isGameOver = tempChess.isGameOver();
      const captured = Boolean(moveResult.captured);

      triggerMoveSfx({
        captured,
        isCastle,
        isCheck,
        isGameOver,
      });

      if (isCheck) {
        fireImpact(moveResult.to, 'check');
      } else if (captured) {
        fireImpact(moveResult.to, 'capture');
      }

      const optimisticRecord: MoveRecord = {
        ply: nextPly,
        san: moveResult.san,
        from: moveResult.from,
        to: moveResult.to,
        color: moveResult.color,
        piece: moveResult.piece,
        captured: moveResult.captured,
        promotion: moveResult.promotion,
        flags: moveResult.flags,
        fenAfter: tempChess.fen(),
      };

      const nextHistory = [...roomState.history, optimisticRecord];
      prevHistoryLenRef.current = nextHistory.length;

      setRoomState((prev) =>
        prev
          ? {
              ...prev,
              fen: tempChess.fen(),
              history: nextHistory,
              turn: tempChess.turn(),
              lastMove: { from: moveResult.from, to: moveResult.to },
              inCheck: isCheck,
            }
          : prev
      );

      socket.emit('game:move', {
        roomId: roomState.roomId,
        from,
        to,
        promotion,
      });

      return true;
    },
    [roomState, role, fireImpact]
  );

  const resign = useCallback(() => {
    if (!socketRef.current || !roomState) return;
    socketRef.current.emit('game:resign', { roomId: roomState.roomId });
  }, [roomState]);

  const offerDraw = useCallback(() => {
    if (!socketRef.current || !roomState) return;
    socketRef.current.emit('game:draw_offer', { roomId: roomState.roomId });
  }, [roomState]);

  const acceptDraw = useCallback(() => {
    if (!socketRef.current || !roomState) return;
    socketRef.current.emit('game:draw_accept', { roomId: roomState.roomId });
  }, [roomState]);

  const declineDraw = useCallback(() => {
    if (!socketRef.current || !roomState) return;
    socketRef.current.emit('game:draw_decline', { roomId: roomState.roomId });
  }, [roomState]);

  const requestRematch = useCallback(() => {
    if (!socketRef.current || !roomState) return;
    socketRef.current.emit('game:rematch_request', { roomId: roomState.roomId });
  }, [roomState]);

  // Derived board state for current or inspected history turn
  const inspectedState = useMemo(() => {
    if (!roomState) {
      return {
        fen: INITIAL_FEN,
        lastMove: null,
        inCheck: false,
        turn: 'w' as const,
        isViewingPast: false,
        currentPly: 0,
        totalPlies: 0,
        historySlice: [] as MoveRecord[],
      };
    }

    const totalPlies = roomState.history.length;
    const effectivePly =
      viewPly === null ? totalPlies : Math.max(0, Math.min(totalPlies, viewPly));
    const isViewingPast = effectivePly < totalPlies;

    if (!isViewingPast) {
      return {
        fen: roomState.fen,
        lastMove: roomState.lastMove,
        inCheck: roomState.inCheck,
        turn: roomState.turn,
        isViewingPast: false,
        currentPly: totalPlies,
        totalPlies,
        historySlice: roomState.history,
      };
    }

    if (effectivePly === 0) {
      return {
        fen: INITIAL_FEN,
        lastMove: null,
        inCheck: false,
        turn: 'w' as const,
        isViewingPast: true,
        currentPly: 0,
        totalPlies,
        historySlice: [],
      };
    }

    const rec = roomState.history[effectivePly - 1];
    const checkDetector = new Chess(rec.fenAfter);
    return {
      fen: rec.fenAfter,
      lastMove: { from: rec.from, to: rec.to },
      inCheck: checkDetector.inCheck(),
      turn: checkDetector.turn(),
      isViewingPast: true,
      currentPly: effectivePly,
      totalPlies,
      historySlice: roomState.history.slice(0, effectivePly),
    };
  }, [roomState, viewPly]);

  // Effective orientation: Black sees board from Black's side unless manually flipped
  const orientation: 'w' | 'b' = useMemo(() => {
    const base: 'w' | 'b' = role === 'b' ? 'b' : 'w';
    if (!boardFlippedManual) return base;
    return base === 'w' ? 'b' : 'w';
  }, [role, boardFlippedManual]);

  const flipBoard = useCallback(() => {
    soundManager.play('flip');
    setBoardFlippedManual((v) => !v);
  }, []);

  return {
    connected,
    roomState,
    role,
    errorMsg,
    clearError: () => setErrorMsg(null),
    joining,
    creating,
    displayClocks,
    inspectedState,
    viewPly,
    setViewPly,
    orientation,
    flipBoard,
    impact,
    createRoom,
    makeMove,
    resign,
    offerDraw,
    acceptDraw,
    declineDraw,
    requestRematch,
  };
}
