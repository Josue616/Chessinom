import React, { useEffect } from 'react';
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

export const PromotionModal: React.FC<PromotionModalProps> = ({
  isOpen,
  color,
  onSelect,
  onCancel,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onCancel]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onCancel}
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 px-4 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{ scale: 0.9, y: 12, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.92, y: 8, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 450, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm border-2 border-[#6b4730] bg-[#211c27] p-5 shadow-pixel-lg"
          >
            <div className="mb-1 text-center font-pixel text-sm uppercase tracking-wider text-[#e6b450]">
              Coronación de Peón
            </div>
            <p className="mb-4 text-center text-xs text-[#c7bca8]">
              Elige la pieza a la que deseas promocionar
            </p>

            <div className="grid grid-cols-4 gap-2.5">
              {PROMOTION_OPTIONS.map(({ piece, label }) => {
                const code = `${color}${piece.toUpperCase()}`;
                return (
                  <button
                    key={piece}
                    type="button"
                    onClick={() => {
                      soundManager.play('select');
                      onSelect(piece);
                    }}
                    className="group flex flex-col items-center justify-end border-2 border-[#3d3449] bg-[#18141c] px-2 pb-2.5 pt-3 transition-all hover:-translate-y-1 hover:border-[#e6b450] hover:bg-[#2a2333] active:translate-y-0"
                  >
                    <img
                      src={`/sprites/${code}.svg`}
                      alt={label}
                      className="pixelated mb-2 h-16 w-auto object-contain transition-transform group-hover:scale-110"
                    />
                    <span className="font-pixel text-[11px] text-[#f3ebd8] group-hover:text-[#e6b450]">
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onCancel}
              className="mt-4 w-full border border-[#3d3449] bg-[#151119] py-1.5 font-pixel text-xs text-[#9c9082] transition-colors hover:border-[#6c5f7d] hover:text-[#f3ebd8]"
            >
              Cancelar
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
