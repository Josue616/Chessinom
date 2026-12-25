import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { PlayerColor, PromotionPiece } from '../types';
import { soundManager } from '../utils/soundManager';

interface PromotionModalProps {
  isOpen: boolean;
  color: PlayerColor;
  onSelect: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

const PROMOTION_OPTIONS: { piece: PromotionPiece; label: string }[] = [
  { piece: 'q', label: 'Dama' },
  { piece: 'r', label: 'Torre' },
  { piece: 'b', label: 'Alfil' },
  { piece: 'n', label: 'Caballo' },
];

// Blocks the mobile synthesized `click` / `touchend` left over from the `pointerdown` tap
// that opened the promotion modal on the 8th/1st rank.
const GHOST_CLICK_GUARD_MS = 240;

export const PromotionModal: React.FC<PromotionModalProps> = ({
  isOpen,
  color,
  onSelect,
  onCancel,
}) => {
  const openedAtRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen) return;
    openedAtRef.current = performance.now();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCancel]);

  if (typeof document === 'undefined') {
    return null;
  }

  const isPastGhostWindow = () =>
    performance.now() - openedAtRef.current >= GHOST_CLICK_GUARD_MS;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && isPastGhostWindow()) {
              onCancel();
            }
          }}
          className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/80 p-3 backdrop-blur-[2px]"
          style={{
            paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
            paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
          }}
        >
          <motion.div
            initial={{ scale: 0.92, y: 10, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.94, y: 6, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 460, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[94dvh] w-full max-w-[380px] overflow-y-auto border-2 border-[#e6b450] bg-[#211c27] p-3.5 shadow-pixel-lg sm:p-5"
          >
            <div className="mb-0.5 text-center font-pixel text-xs uppercase tracking-wider text-[#ffd978] sm:text-sm">
              Coronación de Peón
            </div>
            <p className="mb-3 text-center text-[11px] text-[#c7bca8] sm:mb-4 sm:text-xs">
              Elige la pieza para promocionar
            </p>

            <div className="grid grid-cols-4 gap-2 sm:gap-2.5">
              {PROMOTION_OPTIONS.map(({ piece, label }) => {
                const code = `${color}${piece.toUpperCase()}`;
                return (
                  <button
                    key={piece}
                    type="button"
                    onClick={() => {
                      if (!isPastGhostWindow()) return;
                      soundManager.play('select');
                      onSelect(piece);
                    }}
                    className="group flex min-h-[76px] flex-col items-center justify-end border-2 border-[#4a3f59] bg-[#16121b] px-1.5 pb-2 pt-2 transition-all hover:-translate-y-0.5 hover:border-[#e6b450] hover:bg-[#2a2333] active:translate-y-0 sm:min-h-[96px] sm:px-2 sm:pb-2.5 sm:pt-3"
                  >
                    <img
                      src={`/sprites/${code}.svg`}
                      alt={label}
                      draggable={false}
                      className="pixelated mb-1.5 h-11 w-auto object-contain transition-transform group-hover:scale-110 sm:mb-2 sm:h-16"
                    />
                    <span className="font-pixel text-[9px] text-[#f3ebd8] group-hover:text-[#ffd978] sm:text-[11px]">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                if (!isPastGhostWindow()) return;
                soundManager.play('select');
                onCancel();
              }}
              className="mt-3 min-h-[40px] w-full border border-[#4a3f59] bg-[#151119] py-1.5 font-pixel text-[11px] text-[#bfb3a4] transition-colors hover:border-[#7c6d91] hover:text-[#f3ebd8] sm:mt-4 sm:text-xs"
            >
              Cancelar
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
