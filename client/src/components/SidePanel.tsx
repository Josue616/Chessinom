import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  ArrowUpDown,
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
} from 'lucide-react';
import {
  ClockState,
  MoveRecord,
  PlayerColor,
  PlayerRole,
  RoomStateSnapshot,
} from '../types';
import { calculateMaterial } from '../utils/material';
import { soundManager } from '../utils/soundManager';

interface SidePanelProps {
  roomState: RoomStateSnapshot;
  role: PlayerRole;
  orientation: PlayerColor;
  displayClocks: ClockState;
  inspectedFen: string;
  historySlice: MoveRecord[];
  currentPly: number;
  totalPlies: number;
  isViewingPast: boolean;
  onSelectPly: (ply: number | null) => void;
  onFlipBoard: () => void;
  onOfferDraw: () => void;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
  onResign: () => void;
  onReopenResultModal: () => void;
}

function formatClock(ms: number | null): { text: string; isUrgent: boolean } {
  if (ms === null) {
    return { text: '∞', isUrgent: false };
  }
  const clamped = Math.max(0, ms);
  const isUrgent = clamped > 0 && clamped < 30_000;

  if (clamped < 30_000) {
    const totalTenths = Math.floor(clamped / 100);
    const secs = Math.floor(totalTenths / 10);
    const tenths = totalTenths % 10;
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    return {
      text: `${mins}:${String(remSecs).padStart(2, '0')}.${tenths}`,
      isUrgent,
    };
  }

  const totalSecs = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return {
    text: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    isUrgent: false,
  };
}

export const SidePanel: React.FC<SidePanelProps> = ({
  roomState,
  role,
  orientation,
  displayClocks,
  inspectedFen,
  historySlice,
  currentPly,
  totalPlies,
  isViewingPast,
  onSelectPly,
  onFlipBoard,
  onOfferDraw,
  onAcceptDraw,
  onDeclineDraw,
  onResign,
  onReopenResultModal,
}) => {
  const [muted, setMuted] = useState(() => soundManager.isMuted());
  const [confirmResign, setConfirmResign] = useState(false);
  const historyEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return soundManager.subscribe(setMuted);
  }, []);

  // Reset resign confirmation when game ends
  useEffect(() => {
    if (roomState.status !== 'playing') {
      setConfirmResign(false);
    }
  }, [roomState.status]);

  // Auto-scroll SAN history when at present
  useEffect(() => {
    if (!isViewingPast) {
      historyEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [totalPlies, isViewingPast]);

  // Keyboard navigation (← / →) for inspecting past turns
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (currentPly > 0) {
          soundManager.play('select');
          onSelectPly(currentPly - 1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (currentPly < totalPlies) {
          soundManager.play('select');
          onSelectPly(currentPly + 1 >= totalPlies ? null : currentPly + 1);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentPly, totalPlies, onSelectPly]);

  const material = useMemo(
    () => calculateMaterial(inspectedFen, historySlice),
    [inspectedFen, historySlice]
  );

  // Pair moves into full turns: [{ turnNumber: 1, white: MoveRecord, black?: MoveRecord }]
  const movePairs = useMemo(() => {
    const pairs: {
      moveNumber: number;
      white?: MoveRecord;
      black?: MoveRecord;
    }[] = [];

    for (let i = 0; i < roomState.history.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor(i / 2) + 1,
        white: roomState.history[i],
        black: roomState.history[i + 1],
      });
    }
    return pairs;
  }, [roomState.history]);

  const topColor: PlayerColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = orientation === 'w' ? 'w' : 'b';

  const isSeatedPlayer = role === 'w' || role === 'b';
  const isPlaying = roomState.status === 'playing';
  const incomingDrawOffer =
    isPlaying &&
    isSeatedPlayer &&
    roomState.drawOfferFrom !== null &&
    roomState.drawOfferFrom !== role;
  const outgoingDrawOffer =
    isPlaying && isSeatedPlayer && roomState.drawOfferFrom === role;

  const renderPlayerCard = (side: PlayerColor) => {
    const isMe = role === side;
    const isTurn = roomState.status === 'playing' && roomState.turn === side;
    const connected = roomState.playersConnected[side];
    const filled = roomState.seatsFilled[side];
    const capturedList =
      side === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const capturedColorPrefix = side === 'w' ? 'b' : 'w';
    const advantage =
      side === 'w' ? material.netWhiteAdvantage : -material.netWhiteAdvantage;
    const hasTimedClock = displayClocks.initialMs !== null;
    const clock = formatClock(displayClocks[side]);

    return (
      <div
        className={`border-2 p-3 transition-colors ${
          isTurn
            ? 'border-[#e6b450] bg-[#26202e]'
            : 'border-[#352c40] bg-[#1e1924]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative flex h-9 w-9 shrink-0 items-center justify-center border border-[#443952] bg-[#151119]">
              <img
                src={`/sprites/${side}K.svg`}
                alt={side === 'w' ? 'Blancas' : 'Negras'}
                className="pixelated h-7 w-auto object-contain"
              />
              <span
                title={
                  !filled
                    ? 'Asiento libre'
                    : connected
                      ? 'Conectado'
                      : 'Desconectado (esperando reconexión)'
                }
                className={`absolute -bottom-1 -right-1 h-2.5 w-2.5 border border-[#151119] ${
                  !filled
                    ? 'bg-[#6b6375]'
                    : connected
                      ? 'bg-[#4ade80]'
                      : 'bg-[#f59e0b] animate-pulse'
                }`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-pixel text-xs text-[#f3ebd8]">
                  {side === 'w' ? 'Blancas' : 'Negras'}
                </span>
                {isMe && (
                  <span className="border border-[#e6b450]/50 bg-[#e6b450]/15 px-1.5 py-0.5 font-pixel text-[9px] text-[#e6b450]">
                    TÚ
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#9c9082]">
                {!filled
                  ? 'Esperando jugador...'
                  : connected
                    ? isTurn
                      ? 'Pensando...'
                      : 'En línea'
                    : 'Reconectando...'}
              </div>
            </div>
          </div>

          {/* Server-synced Chess Clock */}
          {hasTimedClock && (
            <div
              className={`shrink-0 border-2 px-2.5 py-1 font-mono text-base font-bold tracking-tight transition-colors ${
                clock.isUrgent && isTurn
                  ? 'animate-pulse border-[#e03131] bg-[#421419] text-[#ff6b6b]'
                  : isTurn
                    ? 'border-[#e6b450] bg-[#141018] text-[#fff6df]'
                    : 'border-[#332a3d] bg-[#141018] text-[#8f8499]'
              }`}
            >
              {clock.text}
            </div>
          )}
        </div>

        {/* Captured Pieces & Material Advantage (+3) */}
        <div className="mt-2 flex min-h-[22px] flex-wrap items-center gap-0.5 border-t border-[#2d2536] pt-1.5">
          {capturedList.length === 0 && advantage <= 0 ? (
            <span className="text-[10px] text-[#655b70]">Sin capturas</span>
          ) : (
            capturedList.map((p, idx) => (
              <img
                key={`${p}-${idx}`}
                src={`/sprites/${capturedColorPrefix}${p.toUpperCase()}.svg`}
                alt={p}
                className="pixelated -mr-1 h-5 w-auto object-contain"
              />
            ))
          )}
          {advantage > 0 && (
            <span className="ml-2 border border-[#4a3f59] bg-[#141018] px-1.5 py-0.5 font-pixel text-[10px] text-[#e6b450]">
              +{advantage}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <aside className="flex w-full max-w-[600px] flex-col gap-3 lg:w-[340px] lg:shrink-0">
      {/* Status bar: Spectator count / Mode badge */}
      <div className="flex items-center justify-between border-2 border-[#352c40] bg-[#1d1824] px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="font-pixel text-[11px] uppercase text-[#c7bca8]">
            Sala <strong className="text-[#e6b450]">{roomState.roomId}</strong>
          </span>
          {role === 'spectator' && (
            <span className="flex items-center gap-1 border border-[#60a5fa]/40 bg-[#1e3a5f]/40 px-1.5 py-0.5 font-pixel text-[9px] text-[#93c5fd]">
              <Eye className="h-3 w-3" /> ESPECTADOR
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#9c9082]">
          {roomState.spectatorCount > 0 && (
            <span className="flex items-center gap-1" title="Espectadores en la sala">
              <Eye className="h-3.5 w-3.5 text-[#a78bfa]" />
              {roomState.spectatorCount}
            </span>
          )}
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
        </div>
      </div>

      {/* Top Player Card */}
      {renderPlayerCard(topColor)}

      {/* Incoming Draw Offer Alert */}
      {incomingDrawOffer && (
        <div className="border-2 border-[#e6b450] bg-[#2a2118] p-3 shadow-pixel-sm">
          <p className="mb-2 font-pixel text-[11px] text-[#f6d58e]">
            Tu rival ofrece tablas. ¿Aceptas?
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                soundManager.play('select');
                onAcceptDraw();
              }}
              className="flex flex-1 items-center justify-center gap-1 border border-[#4ade80] bg-[#193825] py-1.5 font-pixel text-[10px] text-[#86efac] hover:bg-[#224d33]"
            >
              <Check className="h-3.5 w-3.5" /> Aceptar
            </button>
            <button
              type="button"
              onClick={() => {
                soundManager.play('select');
                onDeclineDraw();
              }}
              className="flex flex-1 items-center justify-center gap-1 border border-[#6e5d7a] bg-[#1d1824] py-1.5 font-pixel text-[10px] text-[#d4c8be] hover:bg-[#2b2435]"
            >
              <X className="h-3.5 w-3.5" /> Rechazar
            </button>
          </div>
        </div>
      )}

      {/* SAN Move History + Clickable & Arrow-Key Navigation */}
      <div className="flex flex-col border-2 border-[#352c40] bg-[#1b1622]">
        <div className="flex items-center justify-between border-b border-[#2d2536] bg-[#15111a] px-3 py-1.5">
          <span className="font-pixel text-[10px] uppercase tracking-wider text-[#b7ab9a]">
            Historial (SAN)
          </span>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              title="Ir al inicio"
              disabled={currentPly === 0}
              onClick={() => {
                soundManager.play('select');
                onSelectPly(0);
              }}
              className="p-1 text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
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
              className="p-1 text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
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
              className="p-1 text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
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
              className="p-1 text-[#b7ab9a] hover:bg-[#2b2334] hover:text-[#f3ebd8] disabled:opacity-30"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {isViewingPast && (
          <button
            type="button"
            onClick={() => {
              soundManager.play('select');
              onSelectPly(null);
            }}
            className="flex items-center justify-between bg-[#3b2c1a] px-3 py-1 text-left font-pixel text-[10px] text-[#f5c542] hover:bg-[#4d3920]"
          >
            <span>
              Viendo turno {currentPly}/{totalPlies}
            </span>
            <span className="underline">Volver al vivo →</span>
          </button>
        )}

        <div className="pixel-scroll h-44 overflow-y-auto px-2 py-1.5 font-mono text-xs">
          {movePairs.length === 0 ? (
            <div className="flex h-full items-center justify-center text-center text-[11px] text-[#665c72]">
              Aún no hay movimientos registrados.
            </div>
          ) : (
            <div className="flex flex-col gap-0.5">
              {movePairs.map((pair) => (
                <div
                  key={pair.moveNumber}
                  className="grid grid-cols-[36px_1fr_1fr] items-center gap-1 py-0.5"
                >
                  <span className="text-right pr-1.5 text-[11px] text-[#6f647d]">
                    {pair.moveNumber}.
                  </span>

                  {pair.white ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.play('select');
                        onSelectPly(
                          pair.white!.ply === totalPlies ? null : pair.white!.ply
                        );
                      }}
                      className={`px-2 py-0.5 text-left transition-colors ${
                        currentPly === pair.white.ply
                          ? 'bg-[#e6b450]/25 font-bold text-[#ffd978] ring-1 ring-[#e6b450]/60'
                          : 'text-[#e8dfd1] hover:bg-[#2a2333]'
                      }`}
                    >
                      {pair.white.san}
                    </button>
                  ) : (
                    <span />
                  )}

                  {pair.black ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundManager.play('select');
                        onSelectPly(
                          pair.black!.ply === totalPlies ? null : pair.black!.ply
                        );
                      }}
                      className={`px-2 py-0.5 text-left transition-colors ${
                        currentPly === pair.black.ply
                          ? 'bg-[#e6b450]/25 font-bold text-[#ffd978] ring-1 ring-[#e6b450]/60'
                          : 'text-[#e8dfd1] hover:bg-[#2a2333]'
                      }`}
                    >
                      {pair.black.san}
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

      {/* Bottom Player Card */}
      {renderPlayerCard(bottomColor)}

      {/* Quick Action Controls */}
      <div className="border-2 border-[#352c40] bg-[#1d1824] p-2.5">
        {confirmResign ? (
          <div className="flex flex-col gap-2">
            <span className="text-center font-pixel text-[10px] text-[#ff8787]">
              ¿Confirmas que deseas rendirte?
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmResign(false);
                  onResign();
                }}
                className="border border-[#e03131] bg-[#45151b] py-1.5 font-pixel text-[10px] text-[#ffa8a8] hover:bg-[#5c1c24]"
              >
                Sí, rendirme
              </button>
              <button
                type="button"
                onClick={() => {
                  soundManager.play('select');
                  setConfirmResign(false);
                }}
                className="border border-[#4a3f59] bg-[#26202e] py-1.5 font-pixel text-[10px] text-[#d8cfc2] hover:bg-[#322a3d]"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              title={muted ? 'Activar efectos de sonido' : 'Silenciar efectos de sonido'}
              onClick={() => soundManager.toggleMute()}
              className={`flex flex-col items-center justify-center gap-1 border py-2 text-[10px] transition-colors ${
                muted
                  ? 'border-[#5a3b42] bg-[#291a1f] text-[#f08c99]'
                  : 'border-[#3d3449] bg-[#15111a] text-[#d8cfc2] hover:border-[#6f5e85] hover:text-white'
              }`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span className="font-pixel text-[9px]">{muted ? 'Mudo' : 'SFX'}</span>
            </button>

            <button
              type="button"
              title="Girar tablero visualmente"
              onClick={onFlipBoard}
              className="flex flex-col items-center justify-center gap-1 border border-[#3d3449] bg-[#15111a] py-2 text-[#d8cfc2] transition-colors hover:border-[#6f5e85] hover:text-white"
            >
              <ArrowUpDown className="h-4 w-4" />
              <span className="font-pixel text-[9px]">Girar</span>
            </button>

            {roomState.status === 'finished' ? (
              <button
                type="button"
                onClick={() => {
                  soundManager.play('select');
                  onReopenResultModal();
                }}
                className="col-span-2 flex flex-col items-center justify-center gap-1 border border-[#e6b450] bg-[#2b2216] py-2 text-[#f5c542] transition-colors hover:bg-[#3b2e1d]"
              >
                <RotateCcw className="h-4 w-4" />
                <span className="font-pixel text-[9px]">Resultado / Revancha</span>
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
                  className="flex flex-col items-center justify-center gap-1 border border-[#3d3449] bg-[#15111a] py-2 text-[#d8cfc2] transition-colors hover:border-[#e6b450] hover:text-[#e6b450] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Handshake className="h-4 w-4" />
                  <span className="font-pixel text-[9px]">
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
                  className="flex flex-col items-center justify-center gap-1 border border-[#3d3449] bg-[#15111a] py-2 text-[#d8cfc2] transition-colors hover:border-[#e03131] hover:text-[#ff7b7b] disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <Flag className="h-4 w-4" />
                  <span className="font-pixel text-[9px]">Rendirse</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
