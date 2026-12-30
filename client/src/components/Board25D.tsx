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
  moveTo: string;
  isCapture: boolean;
  isPromotion: boolean;
  isCastleRookTarget?: boolean;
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

interface Point2D {
  x: number;
  y: number;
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

/**
 * Closed-form inverse 2D projective homography mapping screen viewport coordinates (x, y)
 * onto canonical board unit coordinates (u, v) in [0, 1]^2 given the 4 projected corners
 * of the 3D-tilted & rotated chessboard plane (NW=a8, NE=h8, SE=h1, SW=a1).
 * Immune to browser CSS-3D negative-Z occlusion and coplanar hit-test Z-fighting.
 */
function invertPerspectiveQuad(
  x: number,
  y: number,
  p0: Point2D,
  p1: Point2D,
  p2: Point2D,
  p3: Point2D
): { u: number; v: number } | null {
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;

  const den = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(den) < 1e-7) return null;

  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;

  const g = (sx * dy2 - dx2 * sy) / den;
  const h = (dx1 * sy - sx * dy1) / den;

  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const c = p0.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  const f = p0.y;

  const W = (d * h - e * g) * x + (b * g - a * h) * y + (a * e - b * d);
  if (Math.abs(W) < 1e-7) return null;

  const u = ((e - f * h) * x + (c * h - b) * y + (b * f - c * e)) / W;
  const v = ((f * g - d) * x + (a - c * g) * y + (c * d - a * f)) / W;

  return { u, v };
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
        moveTo: m.to,
        isCapture: Boolean(m.captured) || m.flags.includes('e'),
        isPromotion: Boolean(m.promotion) || existing?.isPromotion || false,
      });

      // Also allow castling by clicking or dragging the King directly onto its own Rook
      if (m.piece === 'k' && m.flags.includes('k')) {
        const rookSq = m.color === 'w' ? 'h1' : 'h8';
        map.set(rookSq, {
          to: rookSq,
          moveTo: m.to,
          isCapture: false,
          isPromotion: false,
          isCastleRookTarget: true,
        });
      } else if (m.piece === 'k' && m.flags.includes('q')) {
        const rookSq = m.color === 'w' ? 'a1' : 'a8';
        map.set(rookSq, {
          to: rookSq,
          moveTo: m.to,
          isCapture: false,
          isPromotion: false,
          isCastleRookTarget: true,
        });
      }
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
  const cornerNWRef = useRef<HTMLSpanElement | null>(null);
  const cornerNERef = useRef<HTMLSpanElement | null>(null);
  const cornerSERef = useRef<HTMLSpanElement | null>(null);
  const cornerSWRef = useRef<HTMLSpanElement | null>(null);
  const pieceImgsRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const floatingElRef = useRef<HTMLDivElement | null>(null);
  const dragSessionRef = useRef<ActiveDragSession | null>(null);
  const latestPointerPosRef = useRef<Point2D>({ x: 0, y: 0 });
  const hoverSquareRef = useRef<string | null>(null);
  const droppedUidsRef = useRef<Set<string>>(new Set());

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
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

  const registerPieceImg = useCallback(
    (sq: string, el: HTMLImageElement | null, prevEl?: HTMLImageElement | null) => {
      if (el) {
        pieceImgsRef.current.set(sq, el);
      } else if (!prevEl || pieceImgsRef.current.get(sq) === prevEl) {
        pieceImgsRef.current.delete(sq);
      }
    },
    []
  );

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
    setHoveredSquare(null);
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

  // Close a pending promotion picker if the position changes or we can no longer move
  // (e.g. flag fall / resignation while the picker is open)
  useEffect(() => {
    setPendingPromotion(null);
  }, [fen, isViewingPast]);
  useEffect(() => {
    if (!canInteract && !isFlipping) setPendingPromotion(null);
  }, [canInteract, isFlipping]);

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

    const departed: TrackedPiece[] = [];
    for (const [sq, prevPiece] of prev.entries()) {
      if (!usedPrevSquares.has(sq)) {
        departed.push(prevPiece);
      }
    }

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
   * Maps (clientX, clientY) directly onto the 3D-projected 8x8 board floor using exact
   * 4-corner projective homography, plus measures average projected square size.
   */
  const getFloorSquareAtPoint = useCallback(
    (
      clientX: number,
      clientY: number
    ): { square: string | null; sqSize: number } => {
      const nw = cornerNWRef.current;
      const ne = cornerNERef.current;
      const se = cornerSERef.current;
      const sw = cornerSWRef.current;
      if (!nw || !ne || !se || !sw) {
        return { square: null, sqSize: 52 };
      }

      const r0 = nw.getBoundingClientRect();
      const r1 = ne.getBoundingClientRect();
      const r2 = se.getBoundingClientRect();
      const r3 = sw.getBoundingClientRect();

      const p0 = { x: (r0.left + r0.right) * 0.5, y: (r0.top + r0.bottom) * 0.5 };
      const p1 = { x: (r1.left + r1.right) * 0.5, y: (r1.top + r1.bottom) * 0.5 };
      const p2 = { x: (r2.left + r2.right) * 0.5, y: (r2.top + r2.bottom) * 0.5 };
      const p3 = { x: (r3.left + r3.right) * 0.5, y: (r3.top + r3.bottom) * 0.5 };

      const topEdge = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      const botEdge = Math.hypot(p2.x - p3.x, p2.y - p3.y);
      const sqSize = Math.max(28, (topEdge + botEdge) / 16);

      const uv = invertPerspectiveQuad(clientX, clientY, p0, p1, p2, p3);
      if (!uv || uv.u < 0 || uv.u >= 1 || uv.v < 0 || uv.v >= 1) {
        return { square: null, sqSize };
      }

      const col = Math.min(7, Math.max(0, Math.floor(uv.u * 8)));
      const row = Math.min(7, Math.max(0, Math.floor(uv.v * 8)));
      return {
        square: `${CANONICAL_FILES[col]}${CANONICAL_RANKS[row]}`,
        sqSize,
      };
    },
    []
  );

  /**
   * Resolves both the 3D floor tile AND the upright 2.5D standee silhouette of friendly
   * playable pieces so hovering or clicking ANY part of your piece (base, torso, or crown)
   * shows the grab hand immediately, while never blocking a glowing legal move target tile.
   */
  const resolveInteractiveSquare = useCallback(
    (clientX: number, clientY: number): { square: string | null; sqSize: number } => {
      const { square: floorSquare, sqSize } = getFloorSquareAtPoint(clientX, clientY);

      if (!canInteract) {
        return { square: floorSquare, sqSize };
      }

      // Priority 1: If a piece is already selected and the cursor points directly to one
      // of its legal destination floor tiles, always prioritize that legal destination tile!
      if (selectedSquare && floorSquare && legalTargets.has(floorSquare)) {
        return { square: floorSquare, sqSize };
      }

      // Priority 2: Check if cursor points directly onto the visible 2.5D standee body/head
      // of any friendly playable piece OR of an enemy piece that is a legal capture target
      // (sorted front-most first by screen bottom coordinate).
      let bestFriendlySquare: string | null = null;
      let bestBottomY = -Infinity;

      for (const [sq, piece] of piecesBySquare.entries()) {
        const isFriendly = piece.color === role;
        const isCaptureTarget = Boolean(selectedSquare) && legalTargets.has(sq);
        if (!isFriendly && !isCaptureTarget) continue;
        const imgEl = pieceImgsRef.current.get(sq);
        if (!imgEl) continue;

        const rect = imgEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;

        // Tight central silhouette box matching the sculpted pixel sprite body
        const left = rect.left + rect.width * 0.16;
        const right = rect.right - rect.width * 0.16;
        const top = rect.top + rect.height * 0.08;
        const bottom = rect.bottom - rect.height * 0.02;

        if (
          clientX >= left &&
          clientX <= right &&
          clientY >= top &&
          clientY <= bottom &&
          rect.bottom > bestBottomY
        ) {
          bestBottomY = rect.bottom;
          bestFriendlySquare = sq;
        }
      }

      if (bestFriendlySquare) {
        return { square: bestFriendlySquare, sqSize };
      }

      return { square: floorSquare, sqSize };
    },
    [canInteract, getFloorSquareAtPoint, legalTargets, piecesBySquare, role, selectedSquare]
  );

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

  // Stable promotion handlers reading the latest pending move from a ref
  const pendingPromotionRef = useRef(pendingPromotion);
  pendingPromotionRef.current = pendingPromotion;

  const handlePromotionSelect = useCallback(
    (promotionPiece: PromotionPiece) => {
      const pending = pendingPromotionRef.current;
      setPendingPromotion(null);
      if (!pending) return;
      if (pending.pieceUid) {
        droppedUidsRef.current.add(pending.pieceUid);
      }
      onMove(pending.from, pending.to, promotionPiece);
    },
    [onMove]
  );

  const handlePromotionCancel = useCallback(() => {
    setPendingPromotion(null);
  }, []);

  const handlersRef = useRef({
    getFloorSquareAtPoint,
    executeOrPromptMove,
    cancelActiveDrag,
  });
  handlersRef.current = {
    getFloorSquareAtPoint,
    executeOrPromptMove,
    cancelActiveDrag,
  };

  // Native 120fps viewport-space pointer tracking during drag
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

      const { square: hovered } = handlersRef.current.getFloorSquareAtPoint(
        e.clientX,
        e.clientY
      );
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
        const { square: dropSquare } = handlersRef.current.getFloorSquareAtPoint(
          e.clientX,
          e.clientY
        );
        if (dropSquare && dropSquare !== originSquare) {
          const target = legalMap.get(dropSquare);
          if (target) {
            handlersRef.current.executeOrPromptMove(
              originSquare,
              target.moveTo,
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

  // Unified flat 2D Hit-Surface handlers (100% immune to Chromium CSS-3D Z<0 & coplanar bugs)
  const handleHitSurfacePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragSessionRef.current?.isDragging) return;
    const { square } = resolveInteractiveSquare(e.clientX, e.clientY);
    if (square !== hoveredSquare) {
      setHoveredSquare(square);
    }
  };

  const handleHitSurfacePointerLeave = () => {
    if (!dragSessionRef.current?.isDragging) {
      setHoveredSquare(null);
    }
  };

  const handleHitSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !canInteract) return;

    const { square, sqSize } = resolveInteractiveSquare(e.clientX, e.clientY);
    if (!square) {
      setSelectedSquare(null);
      return;
    }

    setHoveredSquare(square);
    const piece = piecesBySquare.get(square);

    const target = legalTargets.get(square);
    if (
      selectedSquare &&
      target &&
      (target.isCastleRookTarget || !piece || piece.color !== role)
    ) {
      e.preventDefault();
      executeOrPromptMove(selectedSquare, target.moveTo, target);
      return;
    }

    if (piece && piece.color === role) {
      e.preventDefault();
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
        sqWidth: sqSize,
        sqHeight: sqSize,
        isDragging: false,
        wasAlreadySelected,
        legalMap,
      };
      hoverSquareRef.current = square;
    } else {
      setSelectedSquare(null);
    }
  };

  // Compute exact cursor feedback ("la manito") on the flat hit-capture overlay
  const activeCursorClass = useMemo(() => {
    if (dragVisual) return 'cursor-grabbing';
    if (!canInteract || !hoveredSquare) return 'cursor-default';

    const hoveredPiece = piecesBySquare.get(hoveredSquare);
    const isLegalDest =
      selectedSquare !== null &&
      legalTargets.has(hoveredSquare) &&
      (legalTargets.get(hoveredSquare)?.isCastleRookTarget ||
        !hoveredPiece ||
        hoveredPiece.color !== role);

    if (isLegalDest) return 'cursor-pointer';
    if (hoveredPiece && hoveredPiece.color === role) return 'cursor-grab';
    return 'cursor-default';
  }, [canInteract, dragVisual, hoveredSquare, legalTargets, piecesBySquare, role, selectedSquare]);

  return (
    <div
      className={`relative isolate z-0 flex flex-col items-center justify-center select-none ${boardSizeClassName}`}
    >
      {/* Flat 2D Viewport-Plane Hit-Capture Surface (covers board + overhanging rank-8 crowns) */}
      <div
        data-testid="board-hit-surface"
        onPointerMove={handleHitSurfacePointerMove}
        onPointerLeave={handleHitSurfacePointerLeave}
        onPointerDown={handleHitSurfacePointerDown}
        onContextMenu={(e) => {
          if (dragSessionRef.current) {
            e.preventDefault();
            cancelActiveDrag();
          }
        }}
        style={{
          touchAction: 'none',
          pointerEvents: isFlipping ? 'none' : 'auto',
        }}
        className={`absolute -bottom-5 -left-3 -right-3 -top-8 z-30 bg-transparent ${activeCursorClass}`}
      />

      {/* Entire 3D Scene below is pointer-events-none so 3D planes never interfere with hit-testing */}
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
        className="preserve-3d pointer-events-none relative w-full"
      >
        {/* Subtle Flip Zoom Wrapper + Immediate 3D Perspective Stage */}
        <motion.div
          animate={scaleControls}
          style={{ perspective: '1150px' }}
          className="preserve-3d pointer-events-none relative w-full"
        >
          {/* Dedicated Tabletop Perspective Tilt Plane */}
          <div
            style={{
              transform: `rotateX(${tiltDeg}deg)`,
            }}
            className="preserve-3d pointer-events-none relative w-full"
          >
            {/* Physical Turntable 3D Wooden Slab: rotates 180deg in Z on flip */}
            <motion.div
              initial={false}
              animate={{ rotateZ: isFlipped ? 180 : 0 }}
              transition={{ duration: FLIP_DURATION, ease: FLIP_EASE }}
              style={{ transformOrigin: '50% 50%' }}
              className="preserve-3d pointer-events-none relative w-full"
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
              {/* 1. South Side Face */}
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

              {/* 2. North Side Face */}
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

              {/* 3. West Side Face */}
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

              {/* 4. East Side Face */}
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
                className="preserve-3d pixelated pointer-events-none relative w-full border-2 border-[#8b5e3e] p-[16px] sm:p-[20px]"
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

                {/* Recessed inner bezel around the 8x8 playing surface (raised +1px above wood slab to prevent Firefox 3D coplanar Z-fighting) */}
                <div
                  style={{ transform: 'translateZ(1px)' }}
                  className="preserve-3d pointer-events-none relative border-[3px] border-[#26150b] bg-[#26150b]"
                >
                  {/* Fixed Canonical 8x8 Grid (a8..h1) + 4 Corner Homography Anchors */}
                  <div className="preserve-3d pointer-events-none relative grid grid-cols-8 overflow-visible">
                    <span
                      ref={cornerNWRef}
                      className="pointer-events-none absolute left-0 top-0 h-px w-px bg-transparent"
                    />
                    <span
                      ref={cornerNERef}
                      className="pointer-events-none absolute left-full top-0 h-px w-px bg-transparent"
                    />
                    <span
                      ref={cornerSERef}
                      className="pointer-events-none absolute left-full top-full h-px w-px bg-transparent"
                    />
                    <span
                      ref={cornerSWRef}
                      className="pointer-events-none absolute left-0 top-full h-px w-px bg-transparent"
                    />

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

                        const isHoveredPlayable =
                          canInteract &&
                          !dragVisual &&
                          hoveredSquare === square &&
                          Boolean(piece && piece.color === role) &&
                          !isSelected;

                        const isHoveredLegalClick =
                          canInteract &&
                          !dragVisual &&
                          hoveredSquare === square &&
                          Boolean(legalTarget) &&
                          (Boolean(legalTarget?.isCastleRookTarget) ||
                            !piece ||
                            piece.color !== role);

                        const isHoveredDuringDrag =
                          dragVisual !== null && dragHoverSquare === square;
                        const isLegalDragHover =
                          isHoveredDuringDrag && Boolean(legalTarget);

                        return (
                          <div
                            key={square}
                            data-square={square}
                            style={{
                              backgroundImage: isLight
                                ? 'url(/sprites/tile-light.svg)'
                                : 'url(/sprites/tile-dark.svg)',
                              backgroundSize: '100% 100%',
                            }}
                            className="preserve-3d pixelated board-tile-relief pointer-events-none relative aspect-square w-full overflow-visible"
                          >
                            {/* Last move warm translucent highlight */}
                            {isLastMove && (
                              <div
                                style={{ transform: 'translateZ(0.4px)' }}
                                className="pointer-events-none absolute inset-0 bg-[#e8b23c]/36 ring-1 ring-inset ring-[#f5c542]/50"
                              />
                            )}

                            {/* Subtle hover feedback on playable friendly piece square */}
                            {isHoveredPlayable && (
                              <div
                                style={{ transform: 'translateZ(0.45px)' }}
                                className="pointer-events-none absolute inset-0 bg-[#fff3c4]/20 ring-2 ring-inset ring-[#fff3c4]/60"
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
                            {(isLegalDragHover || isHoveredLegalClick) && (
                              <div
                                style={{ transform: 'translateZ(0.6px)' }}
                                className="pointer-events-none absolute inset-0 bg-[#ffe082]/45 ring-[3px] ring-inset ring-[#fff9db]"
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

                            {/* Legal move indicator: Empty square -> centered pixel diamond (omit on castling rook alias so board stays clean) */}
                            {legalTarget && !legalTarget.isCapture && !legalTarget.isCastleRookTarget && (
                              <div
                                style={{ transform: 'translateZ(0.8px)' }}
                                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                              >
                                <div
                                  className={`h-[24%] w-[24%] rotate-45 transition-transform duration-100 ${
                                    isLegalDragHover || isHoveredLegalClick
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
                                  isLegalDragHover || isHoveredLegalClick
                                    ? 'bg-[#e03131]/38'
                                    : 'bg-[#d9383a]/22'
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
                                square={square}
                                moveSeq={piece.moveSeq}
                                slideDelta={piece.slideDelta}
                                justDropped={piece.justDropped}
                                color={piece.color}
                                type={piece.type}
                                isFlipped={isFlipped}
                                tiltDeg={tiltDeg}
                                isSelected={isSelected && !isDraggingFromHere}
                                isHoveredPlayable={isHoveredPlayable}
                                isHiddenDuringDrag={isDraggingFromHere}
                                onRegisterImg={registerPieceImg}
                              />
                            )}

                            {/* Pixel Dust / Spark Particles on Capture or Check */}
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
            <div
              className="absolute -translate-x-1/2 rounded-full bg-black/55 blur-[2.5px]"
              style={{
                width: `${dragVisual.sqWidth * 0.56}px`,
                height: `${dragVisual.sqHeight * 0.19}px`,
                top: `${dragVisual.sqHeight * 0.14}px`,
              }}
            />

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
        onSelect={handlePromotionSelect}
        onCancel={handlePromotionCancel}
      />
    </div>
  );
};
