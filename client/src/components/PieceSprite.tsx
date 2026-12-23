import React from 'react';
import { motion } from 'framer-motion';

interface PieceSpriteProps {
  uid: string;
  color: 'w' | 'b';
  type: string; // 'p' | 'r' | 'n' | 'b' | 'q' | 'k'
  isSelected?: boolean;
  isDragging?: boolean;
  dragOffset?: { x: number; y: number };
}

export const PieceSprite: React.FC<PieceSpriteProps> = ({
  uid,
  color,
  type,
  isSelected = false,
  isDragging = false,
  dragOffset = { x: 0, y: 0 },
}) => {
  const spriteCode = `${color}${type.toUpperCase()}`;
  const elevated = isSelected || isDragging;

  return (
    <motion.div
      layoutId={`board-piece-${uid}`}
      layout={!isDragging}
      transition={{
        layout: {
          type: 'spring',
          stiffness: 520,
          damping: 32,
          mass: 0.68,
        },
      }}
      className="pointer-events-none absolute inset-x-0 bottom-[6%] flex flex-col items-center justify-end select-none"
      style={{
        height: '138%',
        transform: isDragging
          ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`
          : undefined,
      }}
    >
      {/* Elliptical ground shadow projected onto the square floor */}
      <motion.div
        initial={false}
        animate={{
          scaleX: elevated ? 0.82 : 1,
          scaleY: elevated ? 0.78 : 1,
          opacity: elevated ? 0.34 : 0.48,
          y: elevated ? 3 : 0,
        }}
        transition={{ duration: 0.14 }}
        className="absolute bottom-[3%] h-[16%] w-[64%] rounded-full bg-black/80 blur-[1.5px]"
      />

      {/* 2.5D Hi-Bit Pixel Art Sprite (32x48 aspect, taller than square for vertical overlap) */}
      <motion.img
        src={`/sprites/${spriteCode}.svg`}
        alt={spriteCode}
        draggable={false}
        initial={false}
        animate={{
          y: isDragging ? -10 : isSelected ? -6 : [2, -2, 0],
          scale: isDragging ? 1.08 : isSelected ? 1.05 : 1,
        }}
        transition={{
          y: isSelected || isDragging
            ? { type: 'spring', stiffness: 460, damping: 24 }
            : { duration: 0.19, ease: 'easeOut' },
          scale: { type: 'spring', stiffness: 460, damping: 24 },
        }}
        className="pixelated relative z-10 h-full w-auto max-w-none object-contain drop-shadow-[0_2px_2px_rgba(0,0,0,0.45)]"
      />
    </motion.div>
  );
};
