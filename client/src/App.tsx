import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Check, Home, Link2, Users } from 'lucide-react';
import { Lobby } from './components/Lobby';
import { Board25D } from './components/Board25D';
import { SidePanel } from './components/SidePanel';
import { GameOverModal } from './components/GameOverModal';
import { useChessRoom } from './hooks/useChessRoom';
import { soundManager } from './utils/soundManager';

function parseRoomIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/room\/([A-Za-z0-9_-]+)\/?$/i);
  return match ? match[1].toUpperCase() : null;
}

function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      resolve();
    } catch (e) {
      reject(e);
    }
  });
}

export const App: React.FC = () => {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [resultModalDismissed, setResultModalDismissed] = useState(false);

  const navigate = useCallback((nextPath: string) => {
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
      setPathname(nextPath);
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const activeRoomId = useMemo(() => parseRoomIdFromPath(pathname), [pathname]);

  const {
    connected,
    roomState,
    role,
    errorMsg,
    clearError,
    joining,
    creating,
    displayClocks,
    inspectedState,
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
  } = useChessRoom(activeRoomId, navigate);

  // Automatically open GameOverModal whenever the game finishes
  useEffect(() => {
    if (roomState?.status === 'finished') {
      setResultModalDismissed(false);
    }
  }, [roomState?.status, roomState?.endReason, roomState?.winner]);

  const handleCopyInviteLink = () => {
    if (!roomState) return;
    const url = `${window.location.origin}/room/${roomState.roomId}`;
    soundManager.play('select');
    copyTextToClipboard(url).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    });
  };

  const handleCopyRoomCode = () => {
    if (!roomState) return;
    soundManager.play('select');
    copyTextToClipboard(roomState.roomId).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  };

  if (!activeRoomId) {
    return (
      <main className="table-surface min-h-screen w-full">
        <Lobby
          connected={connected}
          creating={creating}
          errorMsg={errorMsg}
          onCreateRoom={createRoom}
          onJoinRoom={(code) => {
            clearError();
            navigate(`/room/${code}`);
          }}
        />
      </main>
    );
  }

  return (
    <main className="table-surface flex min-h-screen w-full flex-col">
      {/* Top Navbar */}
      <header className="border-b border-[#2b2334] bg-[#141019]/90 px-4 py-2.5 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              soundManager.play('select');
              clearError();
              navigate('/');
            }}
            className="flex items-center gap-2 font-pixel text-base tracking-wider text-[#f3ebd8] transition-colors hover:text-[#e6b450]"
          >
            <img
              src="/sprites/wN.svg"
              alt="Chessinom"
              className="pixelated h-7 w-auto"
            />
            <span>
              CHESS<span className="text-[#e6b450]">INOM</span>
            </span>
          </button>

          <div className="flex items-center gap-2">
            {roomState && (
              <button
                type="button"
                onClick={handleCopyInviteLink}
                className="flex items-center gap-1.5 border border-[#6b4730] bg-[#241c2c] px-3 py-1.5 font-pixel text-[10px] text-[#f5c542] transition-colors hover:border-[#e6b450] hover:bg-[#30253b]"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                    <span className="text-[#86efac]">¡Enlace copiado!</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Copiar enlace</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                soundManager.play('select');
                clearError();
                navigate('/');
              }}
              className="flex items-center gap-1 border border-[#3a3047] bg-[#1b1622] px-2.5 py-1.5 font-pixel text-[10px] text-[#bfb3a4] hover:border-[#68577d] hover:text-white"
            >
              <Home className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lobby</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Room Area */}
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-center justify-center px-3 py-5 sm:px-6">
        {!roomState ? (
          <div className="border-2 border-[#473c57] bg-[#1f1926] p-8 text-center shadow-pixel-lg">
            {errorMsg ? (
              <>
                <p className="mb-4 font-pixel text-xs text-[#ff8787]">{errorMsg}</p>
                <button
                  type="button"
                  onClick={() => {
                    clearError();
                    navigate('/');
                  }}
                  className="border-2 border-[#e6b450] bg-[#2c2336] px-5 py-2.5 font-pixel text-xs text-[#ffd978] hover:bg-[#392e46]"
                >
                  Volver al Lobby
                </button>
              </>
            ) : (
              <p className="font-pixel text-xs text-[#d8cfc2]">
                {joining || !connected
                  ? `Conectando a la sala ${activeRoomId}...`
                  : 'Cargando sala...'}
              </p>
            )}
          </div>
        ) : (
          <div className="flex w-full flex-col items-center justify-center gap-6 lg:flex-row lg:items-start lg:gap-8">
            {/* Center Column: Waiting Invite Banner (if waiting) + 2.5D Pixel Board */}
            <div className="flex w-full max-w-[600px] flex-col items-center gap-4">
              {roomState.status === 'waiting' && (
                <div className="w-full border-2 border-[#e6b450] bg-[#231d2b] p-4 shadow-pixel-md">
                  <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                    <div>
                      <div className="flex items-center gap-2 font-pixel text-xs text-[#ffd978]">
                        <Users className="h-4 w-4 animate-pulse" />
                        <span>Esperando a tu rival...</span>
                      </div>
                      <p className="mt-1 text-xs text-[#b5a998]">
                        Comparte el enlace o el código para iniciar la partida al instante.
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        title="Copiar código de sala"
                        className="flex items-center gap-1.5 border-2 border-[#4d405e] bg-[#141019] px-3 py-2 font-pixel text-sm tracking-widest text-[#f3ebd8] hover:border-[#a78bfa]"
                      >
                        <span>{roomState.roomId}</span>
                        {copiedCode ? (
                          <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 text-[#8f839e]" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleCopyInviteLink}
                        className="flex items-center gap-1.5 border-2 border-[#ffd978] bg-[#d49b2a] px-3.5 py-2 font-pixel text-[11px] uppercase text-[#18141c] shadow-[0_3px_0_0_#75500e] transition-all hover:bg-[#e5ad3b] active:translate-y-0.5"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="h-4 w-4" />
                            <span>¡Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="h-4 w-4" />
                            <span>Copiar enlace</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="w-full border border-[#e03131] bg-[#36151a] px-3 py-1.5 text-center font-pixel text-[10px] text-[#ffa8a8]">
                  {errorMsg}
                </div>
              )}

              <Board25D
                fen={inspectedState.fen}
                orientation={orientation}
                role={role}
                turn={inspectedState.turn}
                status={roomState.status}
                isViewingPast={inspectedState.isViewingPast}
                lastMove={inspectedState.lastMove}
                inCheck={inspectedState.inCheck}
                impact={impact}
                onMove={makeMove}
              />
            </div>

            {/* Compact Side Panel */}
            <SidePanel
              roomState={roomState}
              role={role}
              orientation={orientation}
              displayClocks={displayClocks}
              inspectedFen={inspectedState.fen}
              historySlice={inspectedState.historySlice}
              currentPly={inspectedState.currentPly}
              totalPlies={inspectedState.totalPlies}
              isViewingPast={inspectedState.isViewingPast}
              onSelectPly={setViewPly}
              onFlipBoard={flipBoard}
              onOfferDraw={offerDraw}
              onAcceptDraw={acceptDraw}
              onDeclineDraw={declineDraw}
              onResign={resign}
              onReopenResultModal={() => setResultModalDismissed(false)}
            />
          </div>
        )}
      </div>

      {/* Game Over & Rematch Modal */}
      {roomState && (
        <GameOverModal
          isOpen={roomState.status === 'finished' && !resultModalDismissed}
          winner={roomState.winner}
          endReason={roomState.endReason}
          role={role}
          rematchVotes={roomState.rematchVotes}
          onRematch={requestRematch}
          onCloseToInspect={() => setResultModalDismissed(true)}
          onBackToLobby={() => {
            clearError();
            navigate('/');
          }}
        />
      )}
    </main>
  );
};

export default App;
