import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Copy, Check, Home, Link2, Users, X, ScrollText } from 'lucide-react';
import { Lobby } from './components/Lobby';
import { Board25D } from './components/Board25D';
import {
  SidePanel,
  MoveHistoryPanel,
  QuickControlsBar,
} from './components/SidePanel';
import { PlayerStrip } from './components/PlayerStrip';
import { GameOverModal } from './components/GameOverModal';
import { useChessRoom } from './hooks/useChessRoom';
import { useViewportLayout } from './hooks/useViewportLayout';
import { calculateMaterial } from './utils/material';
import { soundManager } from './utils/soundManager';
import { LanguageToggle, useLanguage } from './utils/i18n';
import { PlayerColor } from './types';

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
  const { t, translateError } = useLanguage();
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [resultModalDismissed, setResultModalDismissed] = useState(false);
  const [portraitHistoryOpen, setPortraitHistoryOpen] = useState(false);

  const viewport = useViewportLayout();
  const isMobileLandscape = viewport.mode === 'mobile-landscape';
  const isPortrait = viewport.mode === 'mobile-portrait';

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

  // Visual background-tab title alert when it becomes your turn (resets to "Chessinom" when visible)
  useEffect(() => {
    const isMyTurn =
      roomState?.status === 'playing' &&
      (role === 'w' || role === 'b') &&
      roomState.turn === role;

    const updateTitle = () => {
      if (document.hidden && isMyTurn) {
        document.title = roomState.inCheck ? t.tabCheck : t.tabYourTurn;
      } else {
        document.title = 'Chessinom';
      }
    };

    updateTitle();
    document.addEventListener('visibilitychange', updateTitle);
    return () => {
      document.removeEventListener('visibilitychange', updateTitle);
      document.title = 'Chessinom';
    };
  }, [roomState?.status, roomState?.turn, roomState?.inCheck, role, t.tabCheck, t.tabYourTurn]);

  // Global keyboard arrow navigation (← / →) for move history inspection
  useEffect(() => {
    if (!roomState) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        if (inspectedState.currentPly > 0) {
          soundManager.play('select');
          setViewPly(inspectedState.currentPly - 1);
        }
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (inspectedState.currentPly < inspectedState.totalPlies) {
          soundManager.play('select');
          setViewPly(
            inspectedState.currentPly + 1 >= inspectedState.totalPlies
              ? null
              : inspectedState.currentPly + 1
          );
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [roomState, inspectedState.currentPly, inspectedState.totalPlies, setViewPly]);

  useEffect(() => {
    if (!isPortrait) {
      setPortraitHistoryOpen(false);
    }
  }, [isPortrait]);

  useEffect(() => {
    if (roomState?.status === 'finished') {
      setResultModalDismissed(false);
    }
  }, [roomState?.status, roomState?.endReason, roomState?.winner]);

  useEffect(() => {
    if (!roomState || !errorMsg) return;
    const timer = window.setTimeout(() => clearError(), 3500);
    return () => window.clearTimeout(timer);
  }, [roomState, errorMsg, clearError]);

  const material = useMemo(
    () => calculateMaterial(inspectedState.fen, inspectedState.historySlice),
    [inspectedState.fen, inspectedState.historySlice]
  );

  const handleCopyInviteLink = useCallback(() => {
    if (!roomState) return;
    const url = `${window.location.origin}/room/${roomState.roomId}`;
    soundManager.play('select');
    copyTextToClipboard(url).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    });
  }, [roomState]);

  const handleCopyRoomCode = useCallback(() => {
    if (!roomState) return;
    soundManager.play('select');
    copyTextToClipboard(roomState.roomId).then(() => {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    });
  }, [roomState]);

  const handleGoLobby = useCallback(() => {
    soundManager.play('select');
    clearError();
    navigate('/');
  }, [clearError, navigate]);

  const translatedError = translateError(errorMsg);

  if (!activeRoomId) {
    return (
      <main className="table-surface min-h-[100dvh] w-full">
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

  const topColor: PlayerColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = orientation === 'w' ? 'w' : 'b';
  const isSeatedPlayer = role === 'w' || role === 'b';
  const incomingDrawOffer =
    roomState?.status === 'playing' &&
    isSeatedPlayer &&
    roomState.drawOfferFrom !== null &&
    roomState.drawOfferFrom !== role;

  const boardSizeClassName = isMobileLandscape
    ? 'w-[min(76dvh,calc(100vw-296px))] max-w-[440px]'
    : isPortrait
      ? 'w-[min(88vw,calc(100dvh-285px))] max-w-[460px]'
      : 'w-[min(540px,70dvh)]';

  return (
    <main className="table-surface relative flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden">
      {/* Top Navbar (hidden in short mobile-landscape; controls move into HUD header) */}
      {!isMobileLandscape && (
        <header className="h-[46px] shrink-0 border-b border-[#2b2334] bg-[#141019]/92 px-3 sm:h-[52px] sm:px-5">
          <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleGoLobby}
              className="flex min-h-[40px] items-center gap-2 font-pixel text-sm tracking-wider text-[#f3ebd8] transition-colors hover:text-[#e6b450] sm:text-base"
            >
              <img
                src="/sprites/wN.svg"
                alt="Chessinom"
                className="pixelated h-6 w-auto sm:h-7"
              />
              <span>
                CHESS<span className="text-[#e6b450]">INOM</span>
              </span>
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {roomState && isPortrait && (
                <span className="border border-[#3a3047] bg-[#1b1622] px-2 py-1 font-pixel text-[10px] text-[#e6b450]">
                  {roomState.roomId}
                </span>
              )}

              <LanguageToggle compact={isPortrait} />

              {roomState && (
                <button
                  type="button"
                  onClick={handleCopyInviteLink}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 border border-[#6b4730] bg-[#241c2c] px-2.5 py-1.5 font-pixel text-[10px] text-[#f5c542] transition-colors hover:border-[#e6b450] hover:bg-[#30253b]"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#4ade80]" />
                      <span className="hidden text-[#86efac] sm:inline">{t.copied}</span>
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t.copyLink}</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleGoLobby}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 border border-[#3a3047] bg-[#1b1622] px-2.5 py-1.5 font-pixel text-[10px] text-[#bfb3a4] hover:border-[#68577d] hover:text-white"
              >
                <Home className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.lobby}</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Floating Error Toast (fixed position -> 0px layout shift on the board) */}
      <AnimatePresence>
        {roomState && translatedError && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="pointer-events-none fixed inset-x-0 top-14 z-[160] flex justify-center px-4"
          >
            <div className="pointer-events-auto flex items-center gap-2 border-2 border-[#e03131] bg-[#36151a]/95 px-3.5 py-2 font-pixel text-[10px] text-[#ffa8a8] shadow-pixel-md">
              <span>{translatedError}</span>
              <button
                type="button"
                onClick={clearError}
                className="p-0.5 text-[#ffc9c9] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Room Body */}
      {!roomState ? (
        <div className="flex flex-1 items-center justify-center px-4">
          <div className="border-2 border-[#473c57] bg-[#1f1926] p-8 text-center shadow-pixel-lg">
            {translatedError ? (
              <>
                <p className="mb-4 font-pixel text-xs text-[#ff8787]">
                  {translatedError}
                </p>
                <button
                  type="button"
                  onClick={handleGoLobby}
                  className="min-h-[42px] border-2 border-[#e6b450] bg-[#2c2336] px-5 py-2.5 font-pixel text-xs text-[#ffd978] hover:bg-[#392e46]"
                >
                  {t.backToLobby}
                </button>
              </>
            ) : (
              <p className="font-pixel text-xs text-[#d8cfc2]">
                {joining || !connected
                  ? t.connectingToRoom(activeRoomId)
                  : t.loadingRoom}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className={
            isMobileLandscape
              ? 'safe-room-shell flex min-h-0 flex-1 flex-row items-center justify-center gap-3'
              : isPortrait
                ? 'safe-room-shell mx-auto flex min-h-0 w-full max-w-[520px] flex-1 flex-col justify-between gap-1.5'
                : 'mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-row items-center justify-center gap-10 px-6 py-3'
          }
        >
          {/* Portrait Only: Fixed Top Opponent Bar */}
          {isPortrait && (
            <PlayerStrip
              side={topColor}
              role={role}
              roomState={roomState}
              displayClocks={displayClocks}
              material={material}
              inCheck={inspectedState.inCheck}
            />
          )}

          {/* Stable Center Board Arena (flat stacking context so overlays always sit above the 3D board) */}
          <div
            key="board-arena-stage"
            className={`relative isolate flex items-center justify-center ${
              isMobileLandscape
                ? 'h-full min-w-0 flex-1 pt-3 pb-2'
                : isPortrait
                  ? 'min-h-0 w-full flex-1 py-2'
                  : 'pt-6 pb-4'
            }`}
          >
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
              tiltDeg={viewport.tiltDeg}
              slabDepthPx={viewport.slabDepthPx}
              boardSizeClassName={boardSizeClassName}
              onMove={makeMove}
            />

            {/* Floating Waiting Invite Overlay */}
            <AnimatePresence>
              {roomState.status === 'waiting' && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.18 }}
                  className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center px-3"
                >
                  <div className="pointer-events-auto w-full max-w-[330px] border-2 border-[#e6b450] bg-[#1e1826]/95 p-4 text-center shadow-pixel-lg backdrop-blur-[2px]">
                    <div className="flex items-center justify-center gap-2 font-pixel text-xs text-[#ffd978]">
                      <Users className="h-4 w-4 animate-pulse" />
                      <span>{t.waitingOpponent}</span>
                    </div>
                    <p className="mt-1.5 text-[11px] text-[#bfb3a2]">
                      {t.waitingSubtitle}
                    </p>

                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        title={t.copyCodeTitle}
                        className="flex min-h-[40px] items-center gap-1.5 border-2 border-[#4d405e] bg-[#130f18] px-3 font-pixel text-sm tracking-widest text-[#f3ebd8] hover:border-[#a78bfa]"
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
                        className="flex min-h-[40px] items-center gap-1.5 border-2 border-[#ffd978] bg-[#d49b2a] px-3 font-pixel text-[10px] uppercase text-[#18141c] shadow-[0_3px_0_0_#75500e] hover:bg-[#e5ad3b] active:translate-y-0.5"
                      >
                        {copiedLink ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            <span>{t.copied}</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="h-3.5 w-3.5" />
                            <span>{t.copyLinkShort}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right HUD (Desktop & Mobile Landscape) OR Fixed Bottom Player + Controls (Portrait) */}
          {isPortrait ? (
            <div className="relative flex w-full shrink-0 flex-col gap-1.5">
              {incomingDrawOffer && (
                <div className="absolute bottom-full left-0 right-0 z-40 mb-1.5 border-2 border-[#e6b450] bg-[#2a2118]/96 p-2.5 shadow-pixel-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-pixel text-[10px] text-[#f6d58e]">
                      {t.acceptDrawQuestion}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.play('select');
                          acceptDraw();
                        }}
                        className="min-h-[36px] border border-[#4ade80] bg-[#193825] px-2.5 font-pixel text-[9px] text-[#86efac]"
                      >
                        {t.accept}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundManager.play('select');
                          declineDraw();
                        }}
                        className="min-h-[36px] border border-[#6e5d7a] bg-[#1d1824] px-2.5 font-pixel text-[9px] text-[#d4c8be]"
                      >
                        {t.decline}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <PlayerStrip
                side={bottomColor}
                role={role}
                roomState={roomState}
                displayClocks={displayClocks}
                material={material}
                inCheck={inspectedState.inCheck}
              />

              <QuickControlsBar
                roomState={roomState}
                role={role}
                showHistoryButton
                onOpenHistory={() => setPortraitHistoryOpen(true)}
                onFlipBoard={flipBoard}
                onOfferDraw={offerDraw}
                onResign={resign}
                onReopenResultModal={() => setResultModalDismissed(false)}
              />
            </div>
          ) : (
            <SidePanel
              roomState={roomState}
              role={role}
              orientation={orientation}
              displayClocks={displayClocks}
              material={material}
              inCheck={inspectedState.inCheck}
              currentPly={inspectedState.currentPly}
              totalPlies={inspectedState.totalPlies}
              isViewingPast={inspectedState.isViewingPast}
              compactLandscape={isMobileLandscape}
              copiedLink={copiedLink}
              onCopyInviteLink={handleCopyInviteLink}
              onNavigateLobby={handleGoLobby}
              onSelectPly={setViewPly}
              onFlipBoard={flipBoard}
              onOfferDraw={offerDraw}
              onAcceptDraw={acceptDraw}
              onDeclineDraw={declineDraw}
              onResign={resign}
              onReopenResultModal={() => setResultModalDismissed(false)}
            />
          )}
        </div>
      )}

      {/* Portrait Collapsible SAN Move History Drawer */}
      <AnimatePresence>
        {isPortrait && portraitHistoryOpen && roomState && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPortraitHistoryOpen(false)}
            className="fixed inset-0 z-[155] flex flex-col justify-end bg-black/65 backdrop-blur-[1px]"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full border-t-2 border-[#e6b450] bg-[#1a1521] p-3 pb-5 shadow-pixel-lg"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-pixel text-xs text-[#ffd978]">
                  <ScrollText className="h-4 w-4" />
                  {t.moveHistoryDrawerTitle}
                </span>
                <button
                  type="button"
                  onClick={() => setPortraitHistoryOpen(false)}
                  className="flex min-h-[38px] min-w-[38px] items-center justify-center border border-[#453a54] bg-[#141019] text-[#d8cfc2]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <MoveHistoryPanel
                history={roomState.history}
                currentPly={inspectedState.currentPly}
                totalPlies={inspectedState.totalPlies}
                isViewingPast={inspectedState.isViewingPast}
                onSelectPly={setViewPly}
                className="h-[42dvh]"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
          onBackToLobby={handleGoLobby}
        />
      )}
    </main>
  );
};

export default App;
