import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  RotateCw,
  Flag,
  Handshake,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Eye,
  RotateCcw,
  Check,
  X,
  Link2,
  Home,
  ScrollText,
} from 'lucide-react';
import {
  ClockState,
  MoveRecord,
  PlayerColor,
  PlayerRole,
  RoomStateSnapshot,
} from '../types';
import { MaterialSummary } from '../utils/material';
import { soundManager } from '../utils/soundManager';
import { PlayerStrip } from './PlayerStrip';

function formatSanChunk(text: string): React.ReactNode {
  const match = text.match(/^(.*?)([+#])?$/);
  const body = (match?.[1] ?? text).replace(/x/g, '×');
  const suffix = match?.[2] ?? '';

  const parts = body.split('×');
  return (
    <>
      {parts.length > 1 ? (
        <>
          <span>{parts[0]}</span>
          <span className="text-[#f08c99]">×</span>
          <span>{parts[1]}</span>
        </>
      ) : (
        <span>{body}</span>
      )}
      {suffix && (
        <span
          className={
            suffix === '#'
              ? 'ml-0.5 font-bold text-[#ff6b6b]'
              : 'ml-0.5 font-bold text-[#ffd978]'
          }
        >
          {suffix}
        </span>
      )}
    </>
  );
}

const MoveNotation: React.FC<{ move: MoveRecord }> = ({ move }) => {
  const pieceCode = `${move.color}${move.piece.toUpperCase()}`;
  const isCastle = move.san.startsWith('O-O');
  const isPromotion = Boolean(move.promotion) && move.san.includes('=');

  if (isCastle) {
    return (
      <span className="inline-flex items-center gap-1.5 leading-none">
        <img
          src={`/sprites/${move.color}K.svg`}
          alt=""
          draggable={false}
          className="pixelated h-4 w-auto shrink-0 object-contain"
        />
        <span className="truncate">{formatSanChunk(move.san)}</span>
      </span>
    );
  }

  if (isPromotion && move.promotion) {
    const eqIdx = move.san.indexOf('=');
    const beforeEq = move.san.slice(0, eqIdx);
    const afterEq = move.san.slice(eqIdx + 2);
    const promoCode = `${move.color}${move.promotion.toUpperCase()}`;

    return (
      <span className="inline-flex items-center gap-1 leading-none">
        <img
          src={`/sprites/${move.color}P.svg`}
          alt=""
          draggable={false}
          className="pixelated h-4 w-auto shrink-0 object-contain opacity-90"
        />
        <span className="truncate">{formatSanChunk(beforeEq)}</span>
        <span className="text-[#8f839e]">=</span>
        <img
          src={`/sprites/${promoCode}.svg`}
          alt=""
          draggable={false}
          className="pixelated h-4 w-auto shrink-0 object-contain"
        />
        {afterEq && formatSanChunk(afterEq)}
      </span>
    );
  }

  // Strip English SAN piece prefix (R, N, B, Q, K) since the pixel sprite icon represents the piece
  const textWithoutPiece = /^[NBRQK]/.test(move.san)
    ? move.san.slice(1)
    : move.san;

  return (
    <span className="inline-flex items-center gap-1.5 leading-none">
      <img
        src={`/sprites/${pieceCode}.svg`}
        alt=""
        draggable={false}
        className={`pixelated h-4 w-auto shrink-0 object-contain ${
          move.piece === 'p' ? 'opacity-85' : ''
        }`}
      />
      <span className="truncate">{formatSanChunk(textWithoutPiece)}</span>
    </span>
  );
};

interface MoveHistoryPanelProps {
  history: MoveRecord[];
  currentPly: number;
  totalPlies: number;
  isViewingPast: boolean;
  onSelectPly: (ply: number | null) => void;
  className?: string;
}

export const MoveHistoryPanel: React.FC<MoveHistoryPanelProps> = ({
  history,
  currentPly,
  totalPlies,
  isViewingPast,
  onSelectPly,
  className = 'h-44',
}) => {
  const historyEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isViewingPast) {
      historyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [totalPlies, isViewingPast]);

  const movePairs = useMemo(() => {
    const pairs: {
      moveNumber: number;
      white?: MoveRecord;
      black?: MoveRecord;
    }[] = [];
    for (let i = 0; i < history.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: history[i],
        black: history[i + 1],
      });
    }
    return pairs;
  }, [history]);

  return (
    <div className={`flex flex-col border-2 border-[#352c40] bg-[#1b1622] ${className}`}>
      {/* Fixed-height header + navigation controls (never shifts height when viewing past) */}
      <div className="flex h-[32px] shrink-0 items-center justify-between border-b border-[#2d2536] bg-[#15111a] px-2.5">
        {isViewingPast ? (
          <button
            type="button"
            onClick={() => {
              soundManager.play('select');
              onSelectPly(null);
            }}
            className="tabular-nums flex items-center gap-1.5 truncate bg-[#3b2c1a] px-1.5 py-0.5 font-pixel text-[9px] text-[#f5c542] hover:bg-[#4d3920]"
          >
            <span>
              Turno {currentPly}/{totalPlies}
            </span>
            <span className="underline">Vivo →</span>
          </button>
        ) : (
          <span className="tabular-nums truncate font-pixel text-[10px] uppercase tracking-wider text-[#b7ab9a]">
            Historial ({totalPlies})
          </span>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            title="Ir al inicio"
            disabled={currentPly === 0}
            onClick={() => {
              soundManager.play('select');
              onSelectPly(0);
            }}
            className="flex h-7 w-7 items-center justify-center text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Jugada anterior (←)"
            disabled={currentPly === 0}
            onClick={() => {
              soundManager.play('select');
              onSelectPly(currentPly - 1);
            }}
            className="flex h-7 w-7 items-center justify-center text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Jugada siguiente (→)"
            disabled={!isViewingPast}
            onClick={() => {
              soundManager.play('select');
              onSelectPly(currentPly + 1 >= totalPlies ? null : currentPly + 1);
            }}
            className="flex h-7 w-7 items-center justify-center text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Ir al presente"
            disabled={!isViewingPast}
            onClick={() => {
              soundManager.play('select');
              onSelectPly(null);
            }}
            className="flex h-7 w-7 items-center justify-center text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable SAN table */}
      <div className="pixel-scroll min-h-0 flex-1 overflow-y-auto px-2 py-1.5 font-mono text-xs">
        {movePairs.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-[11px] text-[#665c72]">
            Sin movimientos aún.
          </div>
        ) : (
          <div className="flex flex-col gap-0.5">
            {movePairs.map((pair) => (
              <div
                key={pair.moveNumber}
                className="grid grid-cols-[30px_1fr_1fr] items-center gap-1 rounded-[2px] py-0.5 odd:bg-[#17131e]/55"
              >
                <span className="tabular-nums pr-1 text-right text-[10px] text-[#6f647d]">
                  {pair.moveNumber}.
                </span>

                {pair.white ? (
                  <button
                    type="button"
                    title={pair.white.san}
                    onClick={() => {
                      soundManager.play('select');
                      onSelectPly(
                        pair.white!.ply === totalPlies ? null : pair.white!.ply
                      );
                    }}
                    className={`flex min-w-0 items-center px-1.5 py-1 text-left transition-colors ${
                      currentPly === pair.white.ply
                        ? 'bg-[#e6b450]/25 font-bold text-[#ffd978] ring-1 ring-[#e6b450]/60'
                        : 'text-[#e8dfd1] hover:bg-[#2a2333]'
                    }`}
                  >
                    <MoveNotation move={pair.white} />
                  </button>
                ) : (
                  <span />
                )}

                {pair.black ? (
                  <button
                    type="button"
                    title={pair.black.san}
                    onClick={() => {
                      soundManager.play('select');
                      onSelectPly(
                        pair.black!.ply === totalPlies ? null : pair.black!.ply
                      );
                    }}
                    className={`flex min-w-0 items-center px-1.5 py-1 text-left transition-colors ${
                      currentPly === pair.black.ply
                        ? 'bg-[#e6b450]/25 font-bold text-[#ffd978] ring-1 ring-[#e6b450]/60'
                        : 'text-[#e8dfd1] hover:bg-[#2a2333]'
                    }`}
                  >
                    <MoveNotation move={pair.black} />
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
            <div ref={historyEndRef} />
          </div>
        )}
      </div>
    </div>
  );
};

interface QuickControlsBarProps {
  roomState: RoomStateSnapshot;
  role: PlayerRole;
  compact?: boolean;
  showHistoryButton?: boolean;
  onOpenHistory?: () => void;
  onFlipBoard: () => void;
  onOfferDraw: () => void;
  onResign: () => void;
  onReopenResultModal: () => void;
}

/**
 * Fixed-height Quick Controls bar (min 44px touch targets) where inline resign confirmation
 * swaps inside the exact same fixed container so 0px layout shift occurs.
 */
export const QuickControlsBar: React.FC<QuickControlsBarProps> = ({
  roomState,
  role,
  compact = false,
  showHistoryButton = false,
  onOpenHistory,
  onFlipBoard,
  onOfferDraw,
  onResign,
  onReopenResultModal,
}) => {
  const [muted, setMuted] = useState(() => soundManager.isMuted());
  const [confirmResign, setConfirmResign] = useState(false);

  useEffect(() => {
    return soundManager.subscribe(setMuted);
  }, []);

  useEffect(() => {
    if (roomState.status !== 'playing') {
      setConfirmResign(false);
    }
  }, [roomState.status]);

  const isSeatedPlayer = role === 'w' || role === 'b';
  const isPlaying = roomState.status === 'playing';
  const outgoingDrawOffer =
    isPlaying && isSeatedPlayer && roomState.drawOfferFrom === role;

  const barHeight = compact ? 'h-[48px]' : 'h-[52px]';

  if (confirmResign) {
    return (
      <div
        className={`flex w-full shrink-0 items-center justify-between gap-2 border-2 border-[#e03131]/80 bg-[#26141a] px-2.5 ${barHeight}`}
      >
        <span className="truncate font-pixel text-[10px] text-[#ffa8a8]">
          ¿Rendirse?
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setConfirmResign(false);
              onResign();
            }}
            className="min-h-[40px] min-w-[44px] border border-[#e03131] bg-[#4c171e] px-3 font-pixel text-[10px] text-[#ffc9c9] hover:bg-[#631e27]"
          >
            Sí
          </button>
          <button
            type="button"
            onClick={() => {
              soundManager.play('select');
              setConfirmResign(false);
            }}
            className="min-h-[40px] min-w-[44px] border border-[#4a3f59] bg-[#26202e] px-3 font-pixel text-[10px] text-[#d8cfc2] hover:bg-[#322a3d]"
          >
            No
          </button>
        </div>
      </div>
    );
  }

  const colsClass = showHistoryButton ? 'grid-cols-5' : 'grid-cols-4';

  return (
    <div
      className={`grid w-full shrink-0 ${colsClass} gap-1.5 border-2 border-[#352c40] bg-[#1d1824] p-1 ${barHeight}`}
    >
      {showHistoryButton && (
        <button
          type="button"
          title="Abrir historial de movimientos"
          onClick={() => {
            soundManager.play('select');
            onOpenHistory?.();
          }}
          className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 border border-[#3d3449] bg-[#15111a] px-1 text-[#d8cfc2] transition-colors hover:border-[#e6b450] hover:text-[#ffd978]"
        >
          <ScrollText className="h-3.5 w-3.5 shrink-0" />
          <span className="tabular-nums truncate font-pixel text-[8px]">
            {roomState.history.length}
          </span>
        </button>
      )}

      <button
        type="button"
        title={muted ? 'Activar efectos de sonido' : 'Silenciar efectos de sonido'}
        onClick={() => soundManager.toggleMute()}
        className={`flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 border px-1 transition-colors ${
          muted
            ? 'border-[#5a3b42] bg-[#291a1f] text-[#f08c99]'
            : 'border-[#3d3449] bg-[#15111a] text-[#d8cfc2] hover:border-[#6f5e85] hover:text-white'
        }`}
      >
        {muted ? (
          <VolumeX className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Volume2 className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="hidden font-pixel text-[9px] sm:inline">
          {muted ? 'Mudo' : 'SFX'}
        </span>
      </button>

      <button
        type="button"
        title="Girar tablero 180°"
        onClick={onFlipBoard}
        className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 border border-[#3d3449] bg-[#15111a] px-1 text-[#d8cfc2] transition-colors hover:border-[#6f5e85] hover:text-white"
      >
        <RotateCw className="h-3.5 w-3.5 shrink-0" />
        <span className="font-pixel text-[8px] sm:text-[9px]">180°</span>
      </button>

      {roomState.status === 'finished' ? (
        <button
          type="button"
          onClick={() => {
            soundManager.play('select');
            onReopenResultModal();
          }}
          className="col-span-2 flex min-h-[40px] items-center justify-center gap-1.5 border border-[#e6b450] bg-[#2b2216] px-2 text-[#f5c542] transition-colors hover:bg-[#3b2e1d]"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate font-pixel text-[9px]">Revancha</span>
        </button>
      ) : (
        <>
          <button
            type="button"
            disabled={!isPlaying || !isSeatedPlayer || outgoingDrawOffer}
            title={
              outgoingDrawOffer
                ? 'Oferta de tablas enviada'
                : 'Ofrecer tablas al rival'
            }
            onClick={() => {
              soundManager.play('select');
              onOfferDraw();
            }}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 border border-[#3d3449] bg-[#15111a] px-1 text-[#d8cfc2] transition-colors hover:border-[#e6b450] hover:text-[#e6b450] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Handshake className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden font-pixel text-[9px] sm:inline">
              {outgoingDrawOffer ? 'Enviada' : 'Tablas'}
            </span>
          </button>

          <button
            type="button"
            disabled={!isPlaying || !isSeatedPlayer}
            title="Rendirse"
            onClick={() => {
              soundManager.play('select');
              setConfirmResign(true);
            }}
            className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 border border-[#3d3449] bg-[#15111a] px-1 text-[#d8cfc2] transition-colors hover:border-[#e03131] hover:text-[#ff7b7b] disabled:cursor-not-allowed disabled:opacity-35"
          >
            <Flag className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden font-pixel text-[9px] sm:inline">Rendirse</span>
          </button>
        </>
      )}
    </div>
  );
};

interface SidePanelProps {
  roomState: RoomStateSnapshot;
  role: PlayerRole;
  orientation: PlayerColor;
  displayClocks: ClockState;
  material: MaterialSummary;
  inCheck: boolean;
  currentPly: number;
  totalPlies: number;
  isViewingPast: boolean;
  compactLandscape?: boolean;
  copiedLink?: boolean;
  onCopyInviteLink?: () => void;
  onNavigateLobby?: () => void;
  onSelectPly: (ply: number | null) => void;
  onFlipBoard: () => void;
  onOfferDraw: () => void;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
  onResign: () => void;
  onReopenResultModal: () => void;
}

export const SidePanel: React.FC<SidePanelProps> = ({
  roomState,
  role,
  orientation,
  displayClocks,
  material,
  inCheck,
  currentPly,
  totalPlies,
  isViewingPast,
  compactLandscape = false,
  copiedLink = false,
  onCopyInviteLink,
  onNavigateLobby,
  onSelectPly,
  onFlipBoard,
  onOfferDraw,
  onAcceptDraw,
  onDeclineDraw,
  onResign,
  onReopenResultModal,
}) => {
  const topColor: PlayerColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = orientation === 'w' ? 'w' : 'b';

  const isSeatedPlayer = role === 'w' || role === 'b';
  const incomingDrawOffer =
    roomState.status === 'playing' &&
    isSeatedPlayer &&
    roomState.drawOfferFrom !== null &&
    roomState.drawOfferFrom !== role;

  return (
    <aside
      className={`relative flex flex-col ${
        compactLandscape
          ? 'h-full w-[248px] shrink-0 justify-between gap-1.5 py-0.5 md:w-[278px]'
          : 'w-full max-w-[540px] gap-2.5 lg:w-[348px] lg:shrink-0'
      }`}
    >
      {/* Top Status / Room Header (fixed height) */}
      <div
        className={`flex shrink-0 items-center justify-between border-2 border-[#352c40] bg-[#1d1824] px-2 ${
          compactLandscape ? 'h-[44px]' : 'h-[42px]'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-pixel text-[10px] uppercase text-[#c7bca8]">
            Sala <strong className="text-[#e6b450]">{roomState.roomId}</strong>
          </span>
          {role === 'spectator' && (
            <span className="flex shrink-0 items-center gap-1 border border-[#60a5fa]/40 bg-[#1e3a5f]/40 px-1 py-0.5 font-pixel text-[8px] text-[#93c5fd]">
              <Eye className="h-2.5 w-2.5" /> ESP
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {roomState.spectatorCount > 0 && (
            <span
              className="tabular-nums flex items-center gap-1 text-[11px] text-[#a78bfa]"
              title="Espectadores"
            >
              <Eye className="h-3 w-3" />
              {roomState.spectatorCount}
            </span>
          )}

          {compactLandscape ? (
            <>
              <button
                type="button"
                title="Copiar enlace de invitación"
                onClick={onCopyInviteLink}
                className="flex h-[38px] min-w-[40px] items-center justify-center border border-[#6b4730] bg-[#241c2c] px-2 text-[#f5c542] hover:border-[#e6b450]"
              >
                {copiedLink ? (
                  <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                title="Volver al Lobby"
                onClick={onNavigateLobby}
                className="flex h-[38px] min-w-[40px] items-center justify-center border border-[#3a3047] bg-[#16121c] px-2 text-[#bfb3a4] hover:text-white"
              >
                <Home className="h-3.5 w-3.5" />
              </button>
            </>
          ) : (
            <span
              className={`font-pixel text-[10px] uppercase ${
                roomState.status === 'playing'
                  ? 'text-[#4ade80]'
                  : roomState.status === 'waiting'
                    ? 'text-[#e6b450]'
                    : 'text-[#c084fc]'
              }`}
            >
              {roomState.status === 'playing'
                ? 'En juego'
                : roomState.status === 'waiting'
                  ? 'Esperando'
                  : 'Finalizada'}
            </span>
          )}
        </div>
      </div>

      {/* Top Opponent Strip (fixed height) */}
      <PlayerStrip
        side={topColor}
        role={role}
        roomState={roomState}
        displayClocks={displayClocks}
        material={material}
        inCheck={inCheck}
        compact={compactLandscape}
      />

      {/* History Container (with floating Draw Offer overlay so 0px shift occurs) */}
      <div
        className={`relative flex flex-col ${
          compactLandscape ? 'min-h-0 flex-1' : 'h-[216px] shrink-0'
        }`}
      >
        <MoveHistoryPanel
          history={roomState.history}
          currentPly={currentPly}
          totalPlies={totalPlies}
          isViewingPast={isViewingPast}
          onSelectPly={onSelectPly}
          className="h-full"
        />

        {/* Floating Incoming Draw Offer Overlay (never pushes cards or board) */}
        {incomingDrawOffer && (
          <div className="absolute inset-x-1.5 top-9 z-30 border-2 border-[#e6b450] bg-[#2a2118]/95 p-2.5 shadow-pixel-md backdrop-blur-[1px]">
            <p className="mb-2 text-center font-pixel text-[10px] text-[#f6d58e]">
              Tu rival ofrece tablas
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  soundManager.play('select');
                  onAcceptDraw();
                }}
                className="flex min-h-[36px] flex-1 items-center justify-center gap-1 border border-[#4ade80] bg-[#193825] font-pixel text-[9px] text-[#86efac] hover:bg-[#224d33]"
              >
                <Check className="h-3.5 w-3.5" /> Aceptar
              </button>
              <button
                type="button"
                onClick={() => {
                  soundManager.play('select');
                  onDeclineDraw();
                }}
                className="flex min-h-[36px] flex-1 items-center justify-center gap-1 border border-[#6e5d7a] bg-[#1d1824] font-pixel text-[9px] text-[#d4c8be] hover:bg-[#2b2435]"
              >
                <X className="h-3.5 w-3.5" /> Rechazar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Player Strip (fixed height) */}
      <PlayerStrip
        side={bottomColor}
        role={role}
        roomState={roomState}
        displayClocks={displayClocks}
        material={material}
        inCheck={inCheck}
        compact={compactLandscape}
      />

      {/* Quick Controls (fixed height) */}
      <QuickControlsBar
        roomState={roomState}
        role={role}
        compact={compactLandscape}
        onFlipBoard={onFlipBoard}
        onOfferDraw={onOfferDraw}
        onResign={onResign}
        onReopenResultModal={onReopenResultModal}
      />
    </aside>
  );
};
