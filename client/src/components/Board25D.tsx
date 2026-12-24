import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess, Square } from 'chess.js';
import { motion, AnimatePresence, useAnimationControls } from 'framer-motion';
import { PieceSprite, FLIP_DURATION, FLIP_EASE } from './PieceSprite';
import { PromotionModal } from './PromotionModal';
import { ImpactEffect } from '../hooks/useChessRoom';
import { PlayerColor, PlayerRole, PromotionPiece, RoomStatus } from '../types';
import { soundManager } from '../utils/soundManager';

interface Board25DProps {
  fen: string;
  orientation: PlayerColor;
  role: PlayerRole;
  turn: PlayerColor;
  status: RoomStatus;
  isViewingPast: boolean;
  lastMove: { from: string; to: string } | null;
  inCheck: boolean;
  impact: ImpactEffect | null;
  tiltDeg: number;
  slabDepthPx: number;
  boardSizeClassName?: string;
  onMove: (from: string, to: string, promotion?: PromotionPiece) => boolean;
}

interface TrackedPiece {
  uid: string;
  square: string;
  moveSeq: number;
  slideDelta: { cols: number; rows: number } | null;
  justDropped: boolean;
  color: 'w' | 'b';
  type: string;
}

interface LegalTarget {
  to: string;
  isCapture: boolean;
  isPromotion: boolean;
}

interface ActiveDragSession {
  pointerId: number;
  originSquare: string;
  piece: TrackedPiece;
  startX: number;
  startY: number;
  sqWidth: number;
  sqHeight: number;
  isDragging: boolean;
  wasAlreadySelected: boolean;
  legalMap: Map<string, LegalTarget>;
}

interface FloatingDragVisual {
  originSquare: string;
  spriteCode: string;
  sqWidth: number;
  sqHeight: number;
}

// Canonical fixed DOM order (a8 -> h1); never reversed on flip!
const CANONICAL_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CANONICAL_RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];
const DRAG_THRESHOLD_PX = 3;

const PARTICLE_VECTORS = [
  { x: -22, y: -18, color: '#fff3c4' },
  { x: 22, y: -20, color: '#e6b450' },
  { x: -26, y: 8, color: '#d8c39e' },
  { x: 24, y: 10, color: '#fff3c4' },
  { x: -10, y: -26, color: '#f07167' },
  { x: 14, y: -24, color: '#e6b450' },
  { x: -15, y: 20, color: '#c4a87e' },
  { x: 17, y: 22, color: '#fff3c4' },
];

function squareToCoords(square: string): { col: number; row: number } {
  return {
    col: CANONICAL_FILES.indexOf(square[0]),
    row: CANONICAL_RANKS.indexOf(square[1]),
  };
}

function computeLegalMapForSquare(chess: Chess, square: string): Map<string, LegalTarget> {
  const map = new Map<string, LegalTarget>();
  try {
    const moves = chess.moves({
      square: square as Square,
      verbose: true,
    });
    for (const m of moves) {
      const existing = map.get(m.to);
      map.set(m.to, {
        to: m.to,
        isCapture: Boolean(m.captured) || m.flags.includes('e'),
        isPromotion: Boolean(m.promotion) || existing?.isPromotion || false,
      });
    }
  } catch {
    // ignore invalid square
  }
  return map;
}

export const Board25D: React.FC<Board25DProps> = ({
  fen,
  orientation,
  role,
  turn,
  status,
  isViewingPast,
  lastMove,
  inCheck,
  impact,
  tiltDeg,
  slabDepthPx,
  boardSizeClassName = 'w-full max-w-[540px]',
  onMove,
}) => {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const floatingElRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<ActiveDragSession | null>(null);
  const latestPointerPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoverSquareRef = useRef<string | null>(null);
  const droppedUidsRef = useRef<Set<string>>(new Set());

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [dragVisual, setDragVisual] = useState<FloatingDragVisual | null>(null);
  const [dragHoverSquare, setDragHoverSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    pieceUid?: string;
  } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [activeParticle, setActiveParticle] = useState<ImpactEffect | null>(null);
  const [isFlipping, setIsFlipping] = useState(false);

  const isFlipped = orientation === 'b';
  const prevFlippedRef = useRef<boolean>(isFlipped);
  const scaleControls = useAnimationControls();

  // Stable UID tracker across moves
  const uidCounterRef = useRef<number>(1);
  const prevPiecesRef = useRef<Map<string, TrackedPiece>>(new Map());

  const canInteract =
    !isFlipping &&
    status === 'playing' &&
    !isViewingPast &&
    (role === 'w' || role === 'b') &&
    role === turn;

  const cancelActiveDrag = useCallback(() => {
    dragSessionRef.current = null;
    hoverSquareRef.current = null;
    setDragVisual(null);
    setDragHoverSquare(null);
    if (typeof document !== 'undefined') {
      document.body.style.cursor = '';
    }
  }, []);

  // Animate physical 180-degree spin zoom-out/return and lock pointer events for 650ms
  useEffect(() => {
    if (prevFlippedRef.current === isFlipped) return;
    prevFlippedRef.current = isFlipped;

    cancelActiveDrag();
    setSelectedSquare(null);
    setIsFlipping(true);

    scaleControls.start({
      scale: [1, 0.91, 1],
      transition: {
        duration: FLIP_DURATION,
        times: [0, 0.5, 1],
        ease: FLIP_EASE,
      },
    });

    const timer = window.setTimeout(() => {
      setIsFlipping(false);
    }, Math.round(FLIP_DURATION * 1000));

    return () => window.clearTimeout(timer);
  }, [isFlipped, scaleControls, cancelActiveDrag]);

  // Subtle screen shake & pixel burst on capture/check
  useEffect(() => {
    if (!impact) return;
    setShaking(true);
    setActiveParticle(impact);

    const shakeTimer = window.setTimeout(() => setShaking(false), 130);
    const particleTimer = window.setTimeout(() => setActiveParticle(null), 360);

    return () => {
      window.clearTimeout(shakeTimer);
      window.clearTimeout(particleTimer);
    };
  }, [impact]);

  // Clear selection & cancel active drag when FEN/turn/history view changes
  useEffect(() => {
    cancelActiveDrag();
    setSelectedSquare(null);
  }, [fen, isViewingPast, canInteract, cancelActiveDrag]);

  // Cleanup cursor on unmount
  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.body.style.cursor = '';
      }
    };
  }, []);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  // Reconcile piece identities & canonical 3D slide deltas
  const piecesBySquare = useMemo(() => {
    const board = chess.board();
    const currentRaw = new Map<string, { color: 'w' | 'b'; type: string }>();

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board[r][f];
        if (cell) {
          const sq = `${CANONICAL_FILES[f]}${CANONICAL_RANKS[r]}`;
          currentRaw.set(sq, { color: cell.color, type: cell.type });
        }
      }
    }

    const prev = prevPiecesRef.current;
    const next = new Map<string, TrackedPiece>();
    const usedPrevSquares = new Set<string>();
    const unmatchedNewSquares: string[] = [];

    // 1. Keep stationary pieces without altering moveSeq
    for (const [sq, piece] of currentRaw.entries()) {
      const prevPiece = prev.get(sq);
      if (prevPiece && prevPiece.color === piece.color && prevPiece.type === piece.type) {
        next.set(sq, {
          ...prevPiece,
          square: sq,
          slideDelta: null,
          justDropped: false,
        });
        usedPrevSquares.add(sq);
      } else {
        unmatchedNewSquares.push(sq);
      }
    }

    // Collect pieces that left their previous squares
    const departed: TrackedPiece[] = [];
    for (const [sq, prevPiece] of prev.entries()) {
      if (!usedPrevSquares.has(sq)) {
        departed.push(prevPiece);
      }
    }

    // 2. Match moved pieces and compute canonical 3D slide delta
    for (const sq of unmatchedNewSquares) {
      const piece = currentRaw.get(sq)!;
      let matchIdx = departed.findIndex(
        (d) => d.color === piece.color && d.type === piece.type
      );
      if (matchIdx === -1 && piece.type !== 'p' && piece.type !== 'k') {
        matchIdx = departed.findIndex((d) => d.color === piece.color && d.type === 'p');
      }

      if (matchIdx !== -1) {
        const matched = departed.splice(matchIdx, 1)[0];
        const wasDroppedByPointer = droppedUidsRef.current.has(matched.uid);
        if (wasDroppedByPointer) {
          droppedUidsRef.current.delete(matched.uid);
        }

        const fromCoords = squareToCoords(matched.square);
        const toCoords = squareToCoords(sq);
        const slideDelta = wasDroppedByPointer
          ? null
          : {
              cols: fromCoords.col - toCoords.col,
              rows: fromCoords.row - toCoords.row,
            };

        next.set(sq, {
          uid: matched.uid,
          square: sq,
          moveSeq: wasDroppedByPointer ? matched.moveSeq : matched.moveSeq + 1,
          slideDelta,
          justDropped: wasDroppedByPointer,
          color: piece.color,
          type: piece.type,
        });
      } else {
        uidCounterRef.current += 1;
        next.set(sq, {
          uid: `${piece.color}${piece.type}-${uidCounterRef.current}`,
          square: sq,
          moveSeq: 0,
          slideDelta: null,
          justDropped: false,
          color: piece.color,
          type: piece.type,
        });
      }
    }

    prevPiecesRef.current = next;
    return next;
  }, [chess]);

  const checkedKingSquare = useMemo(() => {
    if (!inCheck) return null;
    const checkedColor = chess.turn();
    for (const [sq, piece] of piecesBySquare.entries()) {
      if (piece.type === 'k' && piece.color === checkedColor) {
        return sq;
      }
    }
    return null;
  }, [inCheck, chess, piecesBySquare]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !canInteract) return new Map<string, LegalTarget>();
    return computeLegalMapForSquare(chess, selectedSquare);
  }, [chess, selectedSquare, canInteract]);

  /**
   * True 3D perspective & 180-rotation aware hit-testing using the browser's native
   * inverse-projection raycast (`elementsFromPoint`), eliminating any trapezoid or
   * inverted-axis drift when tilted or rotated 180 degrees.
   */
  const getSquareAtClientPoint = useCallback((clientX: number, clientY: number): string | null => {
    if (typeof document === 'undefined') return null;
    const elements = document.elementsFromPoint(clientX, clientY);
    for (const el of elements) {
      if (el instanceof HTMLElement && el.dataset.square) {
        return el.dataset.square;
      }
    }
    return null;
  }, []);

  const executeOrPromptMove = useCallback(
    (from: string, to: string, target: LegalTarget, droppedPieceUid?: string) => {
      if (target.isPromotion) {
        setPendingPromotion({ from, to, pieceUid: droppedPieceUid });
        setSelectedSquare(null);
        return;
      }
      if (droppedPieceUid) {
        droppedUidsRef.current.add(droppedPieceUid);
      }
      onMove(from, to);
      setSelectedSquare(null);
    },
    [onMove]
  );

  const handlersRef = useRef({
    getSquareAtClientPoint,
    executeOrPromptMove,
    cancelActiveDrag,
  });
  handlersRef.current = {
    getSquareAtClientPoint,
    executeOrPromptMove,
    cancelActiveDrag,
  };

  // Native 120fps viewport-space pointer tracking (never inverted even when board is rotated 180deg)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      if (e.pointerType === 'mouse' && (e.buttons & 1) === 0) {
        handlersRef.current.cancelActiveDrag();
        return;
      }

      latestPointerPosRef.current = { x: e.clientX, y: e.clientY };

      const dx = e.clientX - session.startX;
      const dy = e.clientY - session.startY;

      if (!session.isDragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) {
          return;
        }
        session.isDragging = true;
        document.body.style.cursor = 'grabbing';
        setDragVisual({
          originSquare: session.originSquare,
          spriteCode: `${session.piece.color}${session.piece.type.toUpperCase()}`,
          sqWidth: session.sqWidth,
          sqHeight: session.sqHeight,
        });
      }

      if (floatingElRef.current) {
        floatingElRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      }

      const hovered = handlersRef.current.getSquareAtClientPoint(e.clientX, e.clientY);
      if (hovered !== hoverSquareRef.current) {
        hoverSquareRef.current = hovered;
        setDragHoverSquare(hovered);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const session = dragSessionRef.current;
      if (!session || e.pointerId !== session.pointerId) return;

      const wasDragging = session.isDragging;
      const originSquare = session.originSquare;
      const wasAlreadySelected = session.wasAlreadySelected;
      const legalMap = session.legalMap;
      const pieceUid = session.piece.uid;

      handlersRef.current.cancelActiveDrag();

      if (wasDragging) {
        const dropSquare = handlersRef.current.getSquareAtClientPoint(e.clientX, e.clientY);
        if (dropSquare && dropSquare !== originSquare) {
          const target = legalMap.get(dropSquare);
          if (target) {
            handlersRef.current.executeOrPromptMove(
              originSquare,
              dropSquare,
              target,
              pieceUid
            );
            return;
          }
        }
      } else if (wasAlreadySelected) {
        setSelectedSquare(null);
      }
    };

    const handlePointerCancel = () => {
      if (dragSessionRef.current) {
        handlersRef.current.cancelActiveDrag();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    window.addEventListener('blur', handlePointerCancel);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('blur', handlePointerCancel);
    };
  }, []);

  const handleSquarePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    square: string
  ) => {
    if (e.button !== 0 || !canInteract) return;

    const piece = piecesBySquare.get(square);

    const target = legalTargets.get(square);
    if (selectedSquare && target && (!piece || piece.color !== role)) {
      e.preventDefault();
      executeOrPromptMove(selectedSquare, square, target);
      return;
    }

    if (piece && piece.color === role) {
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      const wasAlreadySelected = selectedSquare === square;

      if (!wasAlreadySelected) {
        soundManager.play('select');
        setSelectedSquare(square);
      }

      const legalMap = computeLegalMapForSquare(chess, square);
      latestPointerPosRef.current = { x: e.clientX, y: e.clientY };

      dragSessionRef.current = {
        pointerId: e.pointerId,
        originSquare: square,
        piece,
        startX: e.clientX,
        startY: e.clientY,
        sqWidth: rect.width,
        sqHeight: rect.height,
        isDragging: false,
        wasAlreadySelected,
        legalMap,
      };
      hoverSquareRef.current = square;
    } else {
      setSelectedSquare(null);
    }
  };

  return (
    <div
      className={`preserve-3d relative flex flex-col items-center justify-center select-none ${boardSizeClassName}`}
      style={{
        pointerEvents: isFlipping ? 'none' : 'auto',
      }}
    >
      {/* Screen-shake wrapper (preserves 3D without overflow/filter/opacity) */}
      <motion.div
        animate={
          shaking
            ? {
                x: [0, -3, 3, -2, 2, 0],
                y: [0, 2, -2, 2, -1, 0],
              }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.12 }}
        className="preserve-3d relative w-full"
      >
        {/* Subtle Flip Zoom Wrapper + Immediate 3D Perspective Stage */}
        <motion.div
          animate={scaleControls}
          style={{ perspective: '1150px' }}
          className="preserve-3d relative w-full"
        >
          {/* Dedicated Tabletop Perspective Tilt Plane (never overwritten by scale animation) */}
          <div
            style={{
              transform: `rotateX(${tiltDeg}deg)`,
            }}
            className="preserve-3d relative w-full"
          >
            {/* Physical Turntable 3D Wooden Slab: rotates 180deg in Z on flip */}
            <motion.div
            initial={false}
            animate={{ rotateZ: isFlipped ? 180 : 0 }}
            transition={{ duration: FLIP_DURATION, ease: FLIP_EASE }}
            style={{ transformOrigin: '50% 50%' }}
            className="preserve-3d relative w-full"
          >
            {/* Deep Ambient Shadow projected beneath the 3D slab onto the dark table */}
            <div
              className="pointer-events-none absolute -inset-3 rounded-[10px]"
              style={{
                transform: `translateZ(${-slabDepthPx - 10}px)`,
                background:
                  'radial-gradient(ellipse at 50% 52%, rgba(0, 0, 0, 0.9) 38%, rgba(0, 0, 0, 0.56) 72%, rgba(0, 0, 0, 0) 100%)',
                filter: 'blur(11px)',
              }}
            />

            {/* Solid bottom underside cap of the 3D wooden block */}
            <div
              className="pointer-events-none absolute inset-0 bg-[#180d07]"
              style={{
                transform: `translateZ(${-slabDepthPx}px)`,
              }}
            />

            {/* 4 Physical 3D Side Faces of the Wooden Board Block */}
            {/* 1. South Side Face (Front edge when White) */}
            <div
              className="pixelated pointer-events-none absolute inset-x-0 top-full"
              style={{
                height: `${slabDepthPx}px`,
                transformOrigin: 'top center',
                transform: 'rotateX(-90deg)',
                backgroundImage:
                  'linear-gradient(to bottom, rgba(84, 52, 32, 0.72), rgba(24, 13, 7, 0.92)), url(/sprites/wood-frame.svg)',
                backgroundSize: '100% 100%, 64px 64px',
                boxShadow:
                  'inset 0 2px 0 rgba(255, 222, 173, 0.22), inset 0 -3px 0 #100804, inset 2px 0 0 #2b180d, inset -2px 0 0 #2b180d',
              }}
            />

            {/* 2. North Side Face (Swings to Front edge when rotated 180deg for Black) */}
            <div
              className="pixelated pointer-events-none absolute inset-x-0 bottom-full"
              style={{
                height: `${slabDepthPx}px`,
                transformOrigin: 'bottom center',
                transform: 'rotateX(90deg)',
                backgroundImage:
                  'linear-gradient(to top, rgba(84, 52, 32, 0.72), rgba(24, 13, 7, 0.92)), url(/sprites/wood-frame.svg)',
                backgroundSize: '100% 100%, 64px 64px',
                boxShadow:
                  'inset 0 -2px 0 rgba(255, 222, 173, 0.22), inset 0 3px 0 #100804, inset 2px 0 0 #2b180d, inset -2px 0 0 #2b180d',
              }}
            />

            {/* 3. West Side Face (Left thickness wall) */}
            <div
              className="pixelated pointer-events-none absolute inset-y-0 right-full"
              style={{
                width: `${slabDepthPx}px`,
                transformOrigin: 'right center',
                transform: 'rotateY(-90deg)',
                backgroundImage:
                  'linear-gradient(to left, rgba(72, 44, 27, 0.78), rgba(20, 11, 6, 0.94)), url(/sprites/wood-frame.svg)',
                backgroundSize: '100% 100%, 64px 64px',
                boxShadow:
                  'inset -2px 0 0 rgba(255, 214, 160, 0.16), inset 3px 0 0 #100804',
              }}
            />

            {/* 4. East Side Face (Right thickness wall) */}
            <div
              className="pixelated pointer-events-none absolute inset-y-0 left-full"
              style={{
                width: `${slabDepthPx}px`,
                transformOrigin: 'left center',
                transform: 'rotateY(90deg)',
                backgroundImage:
                  'linear-gradient(to right, rgba(72, 44, 27, 0.78), rgba(20, 11, 6, 0.94)), url(/sprites/wood-frame.svg)',
                backgroundSize: '100% 100%, 64px 64px',
                boxShadow:
                  'inset 2px 0 0 rgba(255, 214, 160, 0.16), inset -3px 0 0 #100804',
              }}
            />

            {/* Top Wooden Frame Slab Surface (z = 0) */}
            <div
              className="preserve-3d pixelated relative w-full border-2 border-[#8b5e3e] p-[16px] sm:p-[20px]"
              style={{
                backgroundImage: 'url(/sprites/wood-frame.svg)',
                backgroundSize: '64px 64px',
                boxShadow:
                  'inset 0 2px 0 rgba(255, 230, 190, 0.25), inset 0 -2px 0 rgba(26, 14, 8, 0.65)',
              }}
            >
              {/* Corner brass pixel rivets */}
              <span className="pointer-events-none absolute left-1.5 top-1.5 h-2 w-2 bg-[#cfa04e] shadow-[1px_1px_0_#2b190e]" />
              <span className="pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 bg-[#cfa04e] shadow-[1px_1px_0_#2b190e]" />
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 h-2 w-2 bg-[#cfa04e] shadow-[1px_1px_0_#2b190e]" />
              <span className="pointer-events-none absolute bottom-1.5 right-1.5 h-2 w-2 bg-[#cfa04e] shadow-[1px_1px_0_#2b190e]" />

              {/* Frame Coordinates (a-h, 1-8) with synchronized -180deg counter-rotation */}
              {/* Canonical Bottom (a-h, active front when White) */}
              <div className="pointer-events-none absolute bottom-[2px] left-[19px] right-[19px] grid grid-cols-8 sm:left-[23px] sm:right-[23px]">
                {CANONICAL_FILES.map((file) => (
                  <motion.span
                    key={`south-${file}`}
                    initial={false}
                    animate={{ rotateZ: isFlipped ? -180 : 0 }}
                    transition={{ duration: FLIP_DURATION, ease: FLIP_EASE }}
                    className={`text-center font-pixel text-[8px] leading-none transition-colors duration-300 sm:text-[9px] ${
                      !isFlipped ? 'text-[#f2e2c4]/90' : 'text-[#c7a882]/35'
                    }`}
                  >
                    {file}
                  </motion.span>
                ))}
              </div>

              {/* Canonical Top (a-h, swings to bottom front as h-a when Black!) */}
              <div className="pointer-events-none absolute left-[19px] right-[19px] top-[2px] grid grid-cols-8 sm:left-[23px] sm:right-[23px]">
                {CANONICAL_FILES.map((file) => (
                  <motion.span
                    key={`north-${file}`}
                    initial={false}
                    animate={{ rotateZ: isFlipped ? -180 : 0 }}
                    transition={{ duration: FLIP_DURATION, ease: FLIP_EASE }}
                    className={`text-center font-pixel text-[8px] leading-none transition-colors duration-300 sm:text-[9px] ${
                      isFlipped ? 'text-[#f2e2c4]/90' : 'text-[#c7a882]/35'
                    }`}
                  >
                    {file}
                  </motion.span>
                ))}
              </div>

              {/* Canonical Left (8-1, active left when White) */}
              <div className="pointer-events-none absolute bottom-[19px] left-[3px] top-[19px] grid grid-rows-8 items-center sm:bottom-[23px] sm:left-[4px] sm:top-[23px]">
                {CANONICAL_RANKS.map((rank) => (
                  <motion.span
                    key={`west-${rank}`}
                    initial={false}
                    animate={{ rotateZ: isFlipped ? -180 : 0 }}
                    transition={{ duration: FLIP_DURATION, ease: FLIP_EASE }}
                    className={`text-center font-pixel text-[8px] leading-none transition-colors duration-300 sm:text-[9px] ${
                      !isFlipped ? 'text-[#f2e2c4]/90' : 'text-[#c7a882]/35'
                    }`}
                  >
                    {rank}
                  </motion.span>
                ))}
              </div>

              {/* Canonical Right (8-1, swings to left side as 1-8 when Black!) */}
              <div className="pointer-events-none absolute bottom-[19px] right-[3px] top-[19px] grid grid-rows-8 items-center sm:bottom-[23px] sm:right-[4px] sm:top-[23px]">
                {CANONICAL_RANKS.map((rank) => (
                  <motion.span
                    key={`east-${rank}`}
                    initial={false}
                    animate={{ rotateZ: isFlipped ? -180 : 0 }}
                    transition={{ duration: FLIP_DURATION, ease: FLIP_EASE }}
                    className={`text-center font-pixel text-[8px] leading-none transition-colors duration-300 sm:text-[9px] ${
                      isFlipped ? 'text-[#f2e2c4]/90' : 'text-[#c7a882]/35'
                    }`}
                  >
                    {rank}
                  </motion.span>
                ))}
              </div>

              {/* Recessed inner bezel around the 8x8 playing surface (preserve-3d, overflow-visible) */}
              <div className="preserve-3d relative border-[3px] border-[#26150b] bg-[#26150b]">
                {/* Fixed Canonical 8x8 Grid (a8..h1) */}
                <div
                  ref={gridRef}
                  onContextMenu={(e) => {
                    if (dragSessionRef.current) {
                      e.preventDefault();
                      cancelActiveDrag();
                    }
                  }}
                  style={{ touchAction: 'none' }}
                  className="preserve-3d relative grid grid-cols-8 overflow-visible"
                >
                  {CANONICAL_RANKS.map((rank, rowIdx) =>
                    CANONICAL_FILES.map((file, colIdx) => {
                      const square = `${file}${rank}`;
                      const isLight = (colIdx + rowIdx) % 2 === 0;

                      const piece = piecesBySquare.get(square);
                      const isSelected = selectedSquare === square;
                      const isDraggingFromHere = dragVisual?.originSquare === square;
                      const legalTarget = legalTargets.get(square);
                      const isLastMove =
                        lastMove?.from === square || lastMove?.to === square;
                      const isKingInCheck = checkedKingSquare === square;
                      const isHoveredDuringDrag =
                        dragVisual !== null && dragHoverSquare === square;
                      const isLegalDragHover =
                        isHoveredDuringDrag && Boolean(legalTarget);

                      return (
                        <div
                          key={square}
                          data-square={square}
                          onPointerDown={(e) => handleSquarePointerDown(e, square)}
                          style={{
                            backgroundImage: isLight
                              ? 'url(/sprites/tile-light.svg)'
                              : 'url(/sprites/tile-dark.svg)',
                            backgroundSize: '100% 100%',
                            touchAction: 'none',
                          }}
                          className={`preserve-3d pixelated board-tile-relief relative aspect-square w-full overflow-visible ${
                            dragVisual
                              ? 'cursor-grabbing'
                              : canInteract && piece && piece.color === role
                                ? 'cursor-grab'
                                : canInteract && legalTarget
                                  ? 'cursor-pointer'
                                  : 'cursor-default'
                          }`}
                        >
                          {/* Last move warm translucent highlight (flat on tile floor z=0.4px) */}
                          {isLastMove && (
                            <div
                              style={{ transform: 'translateZ(0.4px)' }}
                              className="pointer-events-none absolute inset-0 bg-[#e8b23c]/36 ring-1 ring-inset ring-[#f5c542]/50"
                            />
                          )}

                          {/* Selected / origin square tint */}
                          {isSelected && (
                            <div
                              style={{ transform: 'translateZ(0.5px)' }}
                              className="pointer-events-none absolute inset-0 bg-[#ffd56b]/38 ring-2 ring-inset ring-[#fff0b8]/85"
                            />
                          )}

                          {/* Subtle cursor tracking outline while dragging */}
                          {isHoveredDuringDrag && !isLegalDragHover && (
                            <div
                              style={{ transform: 'translateZ(0.6px)' }}
                              className="pointer-events-none absolute inset-0 bg-white/12 ring-2 ring-inset ring-white/35"
                            />
                          )}

                          {/* Vivid target highlight when hovering over a legal destination square */}
                          {isLegalDragHover && (
                            <div
                              style={{ transform: 'translateZ(0.6px)' }}
                              className="pointer-events-none absolute inset-0 bg-[#ffe082]/48 ring-[3px] ring-inset ring-[#fff9db]"
                            />
                          )}

                          {/* King in check pulsing crimson glow */}
                          {isKingInCheck && (
                            <div
                              className="pointer-events-none absolute inset-0 animate-pulse"
                              style={{
                                transform: 'translateZ(0.6px)',
                                background:
                                  'radial-gradient(circle at 50% 55%, rgba(239, 51, 64, 0.82) 0%, rgba(190, 24, 38, 0.44) 62%, rgba(190, 24, 38, 0.12) 100%)',
                                boxShadow: 'inset 0 0 0 2px rgba(255, 92, 104, 0.88)',
                              }}
                            />
                          )}

                          {/* Legal move indicator: Empty square -> centered pixel diamond */}
                          {legalTarget && !legalTarget.isCapture && (
                            <div
                              style={{ transform: 'translateZ(0.8px)' }}
                              className="pointer-events-none absolute inset-0 flex items-center justify-center"
                            >
                              <div
                                className={`h-[24%] w-[24%] rotate-45 transition-transform duration-100 ${
                                  isLegalDragHover
                                    ? 'scale-125 bg-[#18141c]/80'
                                    : 'bg-[#18141c]/45'
                                } shadow-[0_0_0_2px_rgba(255,255,255,0.26)]`}
                              />
                            </div>
                          )}

                          {/* Legal move indicator: Capture square -> highlighted pixel corners */}
                          {legalTarget && legalTarget.isCapture && (
                            <div
                              style={{ transform: 'translateZ(0.8px)' }}
                              className={`pointer-events-none absolute inset-0 transition-colors ${
                                isLegalDragHover ? 'bg-[#e03131]/38' : 'bg-[#d9383a]/22'
                              }`}
                            >
                              <span className="absolute left-[6%] top-[6%] h-[22%] w-[22%] border-l-[3px] border-t-[3px] border-[#e03131]" />
                              <span className="absolute right-[6%] top-[6%] h-[22%] w-[22%] border-r-[3px] border-t-[3px] border-[#e03131]" />
                              <span className="absolute bottom-[6%] left-[6%] h-[22%] w-[22%] border-b-[3px] border-l-[3px] border-[#e03131]" />
                              <span className="absolute bottom-[6%] right-[6%] h-[22%] w-[22%] border-b-[3px] border-r-[3px] border-[#e03131]" />
                            </div>
                          )}

                          {/* Upright 2.5D Standee Piece */}
                          {piece && (
                            <PieceSprite
                              uid={piece.uid}
                              moveSeq={piece.moveSeq}
                              slideDelta={piece.slideDelta}
                              justDropped={piece.justDropped}
                              color={piece.color}
                              type={piece.type}
                              isFlipped={isFlipped}
                              tiltDeg={tiltDeg}
                              isSelected={isSelected && !isDraggingFromHere}
                              isHiddenDuringDrag={isDraggingFromHere}
                            />
                          )}

                          {/* Pixel Dust / Spark Particles on Capture or Check (counter-rotated upright) */}
                          <AnimatePresence>
                            {activeParticle?.square === square && (
                              <div
                                style={{
                                  transform: `translateZ(18px) rotateZ(${isFlipped ? -180 : 0}deg) rotateX(${-tiltDeg}deg)`,
                                }}
                                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                              >
                                {PARTICLE_VECTORS.map((vec, idx) => (
                                  <motion.span
                                    key={`${activeParticle.id}-${idx}`}
                                    initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                                    animate={{
                                      x: vec.x,
                                      y: vec.y,
                                      opacity: 0,
                                      scale: 0.4,
                                    }}
                                    exit={{ opacity: 0 }}
                                    transition={{ duration: 0.32, ease: 'easeOut' }}
                                    className="absolute h-1.5 w-1.5 shadow-[1px_1px_0_rgba(0,0,0,0.65)]"
                                    style={{
                                      backgroundColor:
                                        activeParticle.kind === 'check' && idx % 2 === 0
                                          ? '#ff4d5a'
                                          : vec.color,
                                    }}
                                  />
                                ))}
                              </div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
            </motion.div>
          </div>
        </motion.div>
      </motion.div>

      {/* Body-level Viewport Portal for 1:1 120fps Cursor-Locked Piece Dragging */}
      {dragVisual &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={floatingElRef}
            className="pointer-events-none fixed left-0 top-0 z-[9999] select-none will-change-transform"
            style={{
              transform: `translate3d(${latestPointerPosRef.current.x}px, ${latestPointerPosRef.current.y}px, 0)`,
            }}
          >
            {/* Separated elliptical ground shadow right under cursor on the board floor */}
            <div
              className="absolute -translate-x-1/2 rounded-full bg-black/55 blur-[2.5px]"
              style={{
                width: `${dragVisual.sqWidth * 0.56}px`,
                height: `${dragVisual.sqHeight * 0.19}px`,
                top: `${dragVisual.sqHeight * 0.14}px`,
              }}
            />

            {/* Elevated 2.5D Piece Sprite centered directly on cursor tip */}
            <img
              src={`/sprites/${dragVisual.spriteCode}.svg`}
              alt={dragVisual.spriteCode}
              draggable={false}
              className="pixelated absolute -translate-x-1/2 max-w-none object-contain drop-shadow-[0_12px_10px_rgba(0,0,0,0.6)]"
              style={{
                height: `${dragVisual.sqHeight * 1.44}px`,
                width: 'auto',
                top: `${-dragVisual.sqHeight * 1.15}px`,
              }}
            />
          </div>,
          document.body
        )}

      {/* Visual Pawn Promotion Modal */}
      <PromotionModal
        isOpen={pendingPromotion !== null}
        color={role === 'b' ? 'b' : 'w'}
        onSelect={(promotionPiece) => {
          if (pendingPromotion) {
            if (pendingPromotion.pieceUid) {
              droppedUidsRef.current.add(pendingPromotion.pieceUid);
            }
            onMove(pendingPromotion.from, pendingPromotion.to, promotionPiece);
          }
          setPendingPromotion(null);
        }}
        onCancel={() => setPendingPromotion(null)}
      />
    </div>
  );
};
