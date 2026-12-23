import React from 'react';
import { motion } from 'framer-motion';

interface PieceSpriteProps {
  uid: string;
  dragGen: number;
  justDropped?: boolean;
  color: 'w' | 'b';
  type: string; // 'p' | 'r' | 'n' | 'b' | 'q' | 'k'
  isSelected?: boolean;
  isHiddenDuringDrag?: boolean;
}

export const PieceSprite: React.FC<PieceSpriteProps> = ({
  uid,
  dragGen,
  justDropped = false,
  color,
  type,
  isSelected = false,
  isHiddenDuringDrag = false,
}) => {
  const spriteCode = `${color}${type.toUpperCase()}`;

  return (
    <motion.div
      layoutId={`board-piece-${uid}-g${dragGen}`}
      transition={{
        layout: {
          type: 'spring',
          stiffness: 540,
          damping: 34,
          mass: 0.65,
        },
      }}
      className={`pointer-events-none absolute inset-x-0 bottom-[6%] flex flex-col items-center justify-end select-none ${
        isHiddenDuringDrag ? 'opacity-0' : 'opacity-100'
      }`}
      style={{
        height: '138%',
      }}
    >
      {/* Elliptical ground shadow projected onto the square floor */}
      <motion.div
        initial={false}
        animate={{
          scaleX: isSelected ? 0.82 : 1,
          scaleY: isSelected ? 0.78 : 1,
          opacity: isSelected ? 0.34 : 0.48,
          y: isSelected ? 3 : 0,
        }}
        transition={{ duration: 0.14 }}
        className="absolute bottom-[3%] h-[16%] w-[64%] rounded-full bg-black/80 blur-[1.5px]"
      />

      {/* 2.5D Hi-Bit Pixel Art Sprite (32x48 aspect, taller than square for vertical overlap) */}
      <motion.img
        src={`/sprites/${spriteCode}.svg`}
        alt={spriteCode}
        draggable={false}
        initial={justDropped ? { y: -7, scale: 1.05 } : false}
        animate={{
          y: isSelected ? -6 : 0,
          scale: isSelected ? 1.05 : 1,
        }}
        transition={{
          y: { type: 'spring', stiffness: 500, damping: 26 },
          scale: { type: 'spring', stiffness: 500, damping: 26 },
        }}
        className="pixelated relative z-10 h-full w-auto max-w-none object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]"
      />
    </motion.div>
  );
};
