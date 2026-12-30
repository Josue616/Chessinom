import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Home, Eye } from 'lucide-react';
import { GameEndReason, PlayerColor, PlayerRole } from '../types';
import { soundManager } from '../utils/soundManager';
import { useLanguage } from '../utils/i18n';

interface GameOverModalProps {
  isOpen: boolean;
  winner: PlayerColor | 'draw' | null;
  endReason: GameEndReason;
  role: PlayerRole;
  rematchVotes: PlayerColor[];
  onRematch: () => void;
  onCloseToInspect: () => void;
  onBackToLobby: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  isOpen,
  winner,
  endReason,
  role,
  rematchVotes,
  onRematch,
  onCloseToInspect,
  onBackToLobby,
}) => {
  const { t, translateReason } = useLanguage();
  const isSeated = role === 'w' || role === 'b';
  const myVoteCast = isSeated && rematchVotes.includes(role);
  const opponentVoted =
    isSeated && rematchVotes.some((voter) => voter !== role);

  let headline: string = t.drawHeadline;
  let accentClass = 'text-[#e6b450]';

  if (winner === 'w') {
    headline =
      role === 'w'
        ? t.victoryHeadline
        : role === 'b'
          ? t.defeatHeadline
          : t.whiteWinsHeadline;
    accentClass = role === 'b' ? 'text-[#ff7b7b]' : 'text-[#4ade80]';
  } else if (winner === 'b') {
    headline =
      role === 'b'
        ? t.victoryHeadline
        : role === 'w'
          ? t.defeatHeadline
          : t.blackWinsHeadline;
    accentClass = role === 'w' ? 'text-[#ff7b7b]' : 'text-[#4ade80]';
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[180] flex items-center justify-center bg-black/75 px-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ scale: 0.9, y: 18, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 10, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            className="w-full max-w-md border-2 border-[#7e5539] bg-[#1f1a26] p-6 shadow-pixel-lg"
          >
            {/* Pixel Art Crown / Kings Emblem */}
            <div className="mb-3 flex items-end justify-center gap-3">
              {winner === 'draw' ? (
                <>
                  <img
                    src="/sprites/wK.svg"
                    alt={t.white}
                    className="pixelated h-16 w-auto object-contain"
                  />
                  <span className="pb-3 font-pixel text-lg text-[#e6b450]">½-½</span>
                  <img
                    src="/sprites/bK.svg"
                    alt={t.black}
                    className="pixelated h-16 w-auto object-contain"
                  />
                </>
              ) : (
                <img
                  src={`/sprites/${winner === 'b' ? 'bK' : 'wK'}.svg`}
                  alt={winner === 'b' ? t.black : t.white}
                  className="pixelated h-20 w-auto object-contain drop-shadow-[0_6px_12px_rgba(230,180,80,0.35)]"
                />
              )}
            </div>

            <h2 className={`text-center font-pixel text-xl uppercase ${accentClass}`}>
              {headline}
            </h2>
            <p className="mt-1 text-center font-pixel text-xs text-[#e6b450]">
              {translateReason(endReason)}
            </p>
            <p className="mt-1 text-center text-xs text-[#a99e90]">
              {winner === 'w'
                ? t.whiteWinsSub
                : winner === 'b'
                  ? t.blackWinsSub
                  : t.drawSub}
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              {isSeated && (
                <button
                  type="button"
                  disabled={myVoteCast}
                  onClick={() => {
                    soundManager.play('select');
                    onRematch();
                  }}
                  className={`flex w-full items-center justify-center gap-2 border-2 py-3 font-pixel text-xs uppercase transition-all ${
                    myVoteCast
                      ? 'border-[#4a3f59] bg-[#282230] text-[#b5a9c2]'
                      : 'border-[#f5c542] bg-[#d49b2a] text-[#18141c] shadow-[0_4px_0_0_#7c5611] hover:bg-[#e5ad3b] active:translate-y-0.5 active:shadow-[0_2px_0_0_#7c5611]'
                  }`}
                >
                  <RotateCcw className="h-4 w-4" />
                  {myVoteCast
                    ? t.waitingRematch(rematchVotes.length)
                    : opponentVoted
                      ? t.acceptRematchBtn
                      : t.requestRematchBtn}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.play('select');
                    onCloseToInspect();
                  }}
                  className="flex items-center justify-center gap-1.5 border border-[#453a54] bg-[#16121b] py-2.5 font-pixel text-[10px] text-[#d8cfc2] transition-colors hover:border-[#786691] hover:text-white"
                >
                  <Eye className="h-3.5 w-3.5" /> {t.inspectBoardBtn}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundManager.play('select');
                    onBackToLobby();
                  }}
                  className="flex items-center justify-center gap-1.5 border border-[#453a54] bg-[#16121b] py-2.5 font-pixel text-[10px] text-[#d8cfc2] transition-colors hover:border-[#e6b450] hover:text-[#e6b450]"
                >
                  <Home className="h-3.5 w-3.5" /> {t.goLobbyBtn}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
