import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { motion, AnimatePresence } from 'framer-motion';
import { PieceSprite } from './PieceSprite';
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
  onMove: (from: string, to: string, promotion?: PromotionPiece) => boolean;
}

interface TrackedPiece {
  uid: string;
  color: 'w' | 'b';
  type: string;
}

interface LegalTarget {
  to: string;
  isCapture: boolean;
  isPromotion: boolean;
}

interface DragSession {
  square: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  active: boolean;
  hoveredSquare: string | null;
  wasAlreadySelected: boolean;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const PARTICLE_VECTORS = [
  { x: -24, y: -20, color: '#fff3c4' },
  { x: 24, y: -22, color: '#e6b450' },
  { x: -28, y: 8, color: '#d8c39e' },
  { x: 26, y: 12, color: '#fff3c4' },
  { x: -10, y: -30, color: '#f07167' },
  { x: 14, y: -28, color: '#e6b450' },
  { x: -16, y: 22, color: '#c4a87e' },
  { x: 18, y: 24, color: '#fff3c4' },
];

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
  onMove,
}) => {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragSession | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
  } | null>(null);
  const [shaking, setShaking] = useState(false);
  const [activeParticle, setActiveParticle] = useState<ImpactEffect | null>(null);

  // Stable UID tracker across moves so Framer Motion layoutId glides pieces smoothly
  const uidCounterRef = useRef<number>(1);
  const prevPiecesRef = useRef<Map<string, TrackedPiece>>(new Map());

  const canInteract =
    status === 'playing' &&
    !isViewingPast &&
    (role === 'w' || role === 'b') &&
    role === turn;

  // Trigger subtle 2-3px screen shake (120ms) and pixel dust burst on capture/check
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

  // Clear selection when turn/FEN/history view changes
  useEffect(() => {
    setSelectedSquare(null);
    setDrag(null);
  }, [fen, isViewingPast, orientation]);

  // Parse Chess instance for current FEN
  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  // Reconcile stable piece UIDs from previous board state to current FEN
  const piecesBySquare = useMemo(() => {
    const board = chess.board();
    const currentRaw = new Map<string, { color: 'w' | 'b'; type: string }>();

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board[r][f];
        if (cell) {
          const sq = `${FILES[f]}${RANKS[r]}`;
          currentRaw.set(sq, { color: cell.color, type: cell.type });
        }
      }
    }

    const prev = prevPiecesRef.current;
    const next = new Map<string, TrackedPiece>();
    const usedPrevSquares = new Set<string>();
    const unmatchedNewSquares: string[] = [];

    // 1. Keep stationary pieces with identical color & type
    for (const [sq, piece] of currentRaw.entries()) {
      const prevPiece = prev.get(sq);
      if (prevPiece && prevPiece.color === piece.color && prevPiece.type === piece.type) {
        next.set(sq, prevPiece);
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

    // 2. Match moved pieces (exact color+type first, then promoted pawn color)
    for (const sq of unmatchedNewSquares) {
      const piece = currentRaw.get(sq)!;
      let matchIdx = departed.findIndex(
        (d) => d.color === piece.color && d.type === piece.type
      );
      if (matchIdx === -1 && piece.type !== 'p' && piece.type !== 'k') {
        // Promoted pawn inherits the pawn's UID so it slides smoothly to the 8th/1st rank
        matchIdx = departed.findIndex((d) => d.color === piece.color && d.type === 'p');
      }

      if (matchIdx !== -1) {
        const matched = departed.splice(matchIdx, 1)[0];
        next.set(sq, { uid: matched.uid, color: piece.color, type: piece.type });
      } else {
        uidCounterRef.current += 1;
        next.set(sq, {
          uid: `${piece.color}${piece.type}-${uidCounterRef.current}`,
          color: piece.color,
          type: piece.type,
        });
      }
    }

    prevPiecesRef.current = next;
    return next;
  }, [chess]);

  // Locate King in check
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

  // Compute legal destination targets for selected piece
  const legalTargets = useMemo(() => {
    const map = new Map<string, LegalTarget>();
    if (!selectedSquare || !canInteract) return map;

    try {
      const moves = chess.moves({
        square: selectedSquare as Square,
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
  }, [chess, selectedSquare, canInteract]);

  const visualFiles = useMemo(
    () => (orientation === 'w' ? FILES : [...FILES].reverse()),
    [orientation]
  );
  const visualRanks = useMemo(
    () => (orientation === 'w' ? RANKS : [...RANKS].reverse()),
    [orientation]
  );

  const getSquareAtClientPoint = useCallback(
    (clientX: number, clientY: number): string | null => {
      const el = gridRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null;
      }
      const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
      const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
      return `${visualFiles[col]}${visualRanks[row]}`;
    },
    [visualFiles, visualRanks]
  );

  const executeOrPromptMove = useCallback(
    (from: string, to: string, target: LegalTarget) => {
      if (target.isPromotion) {
        setPendingPromotion({ from, to });
        setSelectedSquare(null);
        return;
      }
      onMove(from, to);
      setSelectedSquare(null);
    },
    [onMove]
  );

  // Global pointer tracking during drag
  useEffect(() => {
    if (!drag) return;

    const handlePointerMove = (e: PointerEvent) => {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const active = drag.active || Math.hypot(dx, dy) > 5;
      const hoveredSquare = active ? getSquareAtClientPoint(e.clientX, e.clientY) : null;

      setDrag((prev) =>
        prev
          ? {
              ...prev,
              dx,
              dy,
              active,
              hoveredSquare,
            }
          : null
      );
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (drag.active) {
        const dropSquare = getSquareAtClientPoint(e.clientX, e.clientY);
        if (dropSquare && dropSquare !== drag.square) {
          const target = legalTargets.get(dropSquare);
          if (target) {
            executeOrPromptMove(drag.square, dropSquare, target);
          }
        }
      } else if (drag.wasAlreadySelected) {
        setSelectedSquare(null);
      }
      setDrag(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [drag, getSquareAtClientPoint, legalTargets, executeOrPromptMove]);

  const handleSquarePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    square: string
  ) => {
    if (e.button !== 0 || !canInteract) return;

    const target = legalTargets.get(square);
    if (selectedSquare && target) {
      // Clicking a legal destination square executes the move immediately
      executeOrPromptMove(selectedSquare, square, target);
      return;
    }

    const piece = piecesBySquare.get(square);
    if (piece && piece.color === role) {
      if (selectedSquare === square) {
        setDrag({
          square,
          startX: e.clientX,
          startY: e.clientY,
          dx: 0,
          dy: 0,
          active: false,
          hoveredSquare: square,
          wasAlreadySelected: true,
        });
      } else {
        soundManager.play('select');
        setSelectedSquare(square);
        setDrag({
          square,
          startX: e.clientX,
          startY: e.clientY,
          dx: 0,
          dy: 0,
          active: false,
          hoveredSquare: square,
          wasAlreadySelected: false,
        });
      }
    } else {
      setSelectedSquare(null);
    }
  };

  return (
    <div className="relative flex w-full max-w-[600px] flex-col items-center select-none">
      {/* Outer 2.5D Wooden Frame with visible 14px 3D bottom lip & deep table shadow */}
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
        className="relative w-full rounded-[4px] border-2 border-[#7e5539] p-3 pt-5 sm:p-4 sm:pt-6"
        style={{
          backgroundImage: 'url(/sprites/wood-frame.svg)',
          backgroundSize: '64px 64px',
          boxShadow:
            '0 14px 0 0 #311d11, 0 16px 0 2px #160d08, 0 28px 50px rgba(0, 0, 0, 0.78), inset 0 2px 0 rgba(255, 224, 178, 0.22)',
        }}
      >
        {/* Corner brass pixel rivets */}
        <span className="pointer-events-none absolute left-2 top-2 h-2 w-2 bg-[#c89646] shadow-[1px_1px_0_#2b190e]" />
        <span className="pointer-events-none absolute right-2 top-2 h-2 w-2 bg-[#c89646] shadow-[1px_1px_0_#2b190e]" />
        <span className="pointer-events-none absolute bottom-2 left-2 h-2 w-2 bg-[#c89646] shadow-[1px_1px_0_#2b190e]" />
        <span className="pointer-events-none absolute bottom-2 right-2 h-2 w-2 bg-[#c89646] shadow-[1px_1px_0_#2b190e]" />

        {/* Recessed inner bezel around the 8x8 playing surface */}
        <div className="relative border-[3px] border-[#2c190e] bg-[#2c190e] shadow-[inset_0_3px_6px_rgba(0,0,0,0.65)]">
          {/* 8x8 2.5D Grid: overflow-visible allows tall sprites to tower above their square */}
          <div
            ref={gridRef}
            className="relative grid grid-cols-8 overflow-visible"
          >
            {visualRanks.map((rank, visualRow) =>
              visualFiles.map((file, visualCol) => {
                const square = `${file}${rank}`;
                const fileIdx = FILES.indexOf(file);
                const rankIdx = RANKS.indexOf(rank);
                const isLight = (fileIdx + rankIdx) % 2 === 0;

                const piece = piecesBySquare.get(square);
                const isSelected = selectedSquare === square;
                const isDraggingThis =
                  drag?.square === square && drag.active;
                const legalTarget = legalTargets.get(square);
                const isLastMove =
                  lastMove?.from === square || lastMove?.to === square;
                const isKingInCheck = checkedKingSquare === square;
                const isDragHover =
                  drag?.active &&
                  drag.hoveredSquare === square &&
                  Boolean(legalTarget);

                // Dynamic z-index by visual row (top=10 -> bottom=24) so front rows overlap pieces behind them
                let squareZ = 10 + visualRow * 2;
                if (isSelected) squareZ = 70;
                if (isDraggingThis) squareZ = 120;
                if (activeParticle?.square === square) squareZ = Math.max(squareZ, 90);

                return (
                  <div
                    key={square}
                    onPointerDown={(e) => handleSquarePointerDown(e, square)}
                    style={{
                      zIndex: squareZ,
                      backgroundImage: isLight
                        ? 'url(/sprites/tile-light.svg)'
                        : 'url(/sprites/tile-dark.svg)',
                      backgroundSize: '100% 100%',
                      touchAction: canInteract ? 'none' : 'auto',
                    }}
                    className={`pixelated relative aspect-[1/0.92] w-full overflow-visible ${
                      canInteract && (legalTarget || (piece && piece.color === role))
                        ? 'cursor-pointer'
                        : 'cursor-default'
                    }`}
                  >
                    {/* Last move warm translucent highlight */}
                    {isLastMove && (
                      <div className="pointer-events-none absolute inset-0 bg-[#e8b23c]/35 ring-1 ring-inset ring-[#f5c542]/45" />
                    )}

                    {/* Selected square tint */}
                    {isSelected && (
                      <div className="pointer-events-none absolute inset-0 bg-[#ffd56b]/35 ring-2 ring-inset ring-[#fff0b8]/80" />
                    )}

                    {/* Drag hover target glow */}
                    {isDragHover && (
                      <div className="pointer-events-none absolute inset-0 bg-[#ffe082]/40 ring-2 ring-inset ring-[#fff8dc]" />
                    )}

                    {/* King in check pulsing crimson glow */}
                    {isKingInCheck && (
                      <div
                        className="pointer-events-none absolute inset-0 animate-pulse"
                        style={{
                          background:
                            'radial-gradient(circle at 50% 60%, rgba(239, 51, 64, 0.78) 0%, rgba(190, 24, 38, 0.42) 62%, rgba(190, 24, 38, 0.1) 100%)',
                          boxShadow: 'inset 0 0 0 2px rgba(255, 92, 104, 0.85)',
                        }}
                      />
                    )}

                    {/* Legal move indicator: Empty square -> centered pixel diamond */}
                    {legalTarget && !legalTarget.isCapture && (
                      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                        <div
                          className={`h-[24%] w-[24%] rotate-45 transition-transform duration-100 ${
                            isDragHover ? 'scale-125 bg-[#18141c]/70' : 'bg-[#18141c]/42'
                          } shadow-[0_0_0_2px_rgba(255,255,255,0.22)]`}
                        />
                      </div>
                    )}

                    {/* Legal move indicator: Capture square -> highlighted pixel corners around enemy */}
                    {legalTarget && legalTarget.isCapture && (
                      <div className="pointer-events-none absolute inset-0 bg-[#d9383a]/20">
                        <span className="absolute left-[6%] top-[6%] h-[22%] w-[22%] border-l-[3px] border-t-[3px] border-[#e03131]" />
                        <span className="absolute right-[6%] top-[6%] h-[22%] w-[22%] border-r-[3px] border-t-[3px] border-[#e03131]" />
                        <span className="absolute bottom-[6%] left-[6%] h-[22%] w-[22%] border-b-[3px] border-l-[3px] border-[#e03131]" />
                        <span className="absolute bottom-[6%] right-[6%] h-[22%] w-[22%] border-b-[3px] border-r-[3px] border-[#e03131]" />
                      </div>
                    )}

                    {/* Coordinates discreetly integrated on left column (1-8) and bottom row (a-h) */}
                    {visualCol === 0 && (
                      <span
                        className={`pointer-events-none absolute left-1 top-0.5 font-pixel text-[9px] leading-none sm:text-[10px] ${
                          isLight ? 'text-[#5b7855]' : 'text-[#ead9b5]/85'
                        }`}
                      >
                        {rank}
                      </span>
                    )}
                    {visualRow === 7 && (
                      <span
                        className={`pointer-events-none absolute bottom-0.5 right-1 font-pixel text-[9px] leading-none sm:text-[10px] ${
                          isLight ? 'text-[#5b7855]' : 'text-[#ead9b5]/85'
                        }`}
                      >
                        {file}
                      </span>
                    )}

                    {/* Piece Sprite */}
                    {piece && (
                      <PieceSprite
                        uid={piece.uid}
                        color={piece.color}
                        type={piece.type}
                        isSelected={isSelected}
                        isDragging={Boolean(isDraggingThis)}
                        dragOffset={
                          isDraggingThis && drag
                            ? { x: drag.dx, y: drag.dy }
                            : { x: 0, y: 0 }
                        }
                      />
                    )}

                    {/* Pixel Dust / Spark Particles on Capture or Check */}
                    <AnimatePresence>
                      {activeParticle?.square === square && (
                        <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center">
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
                              className="absolute h-1.5 w-1.5 shadow-[1px_1px_0_rgba(0,0,0,0.6)]"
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
      </motion.div>

      {/* Visual Pawn Promotion Modal */}
      <PromotionModal
        isOpen={pendingPromotion !== null}
        color={role === 'b' ? 'b' : 'w'}
        onSelect={(promotionPiece) => {
          if (pendingPromotion) {
            onMove(pendingPromotion.from, pendingPromotion.to, promotionPiece);
          }
          setPendingPromotion(null);
        }}
        onCancel={() => setPendingPromotion(null)}
      />
    </div>
  );
};
