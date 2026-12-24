import React, { useCallback } from 'react';
import { motion } from 'framer-motion';

export const FLIP_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const FLIP_DURATION = 0.65;

interface PieceSpriteProps {
  uid: string;
  square: string;
  moveSeq: number;
  slideDelta: { cols: number; rows: number } | null;
  justDropped?: boolean;
  color: 'w' | 'b';
  type: string; // 'p' | 'r' | 'n' | 'b' | 'q' | 'k'
  isFlipped: boolean;
  tiltDeg: number;
  isSelected?: boolean;
  isHoveredPlayable?: boolean;
  isHiddenDuringDrag?: boolean;
  onRegisterImg?: (
    square: string,
    el: HTMLImageElement | null,
    prevEl?: HTMLImageElement | null
  ) => void;
}

export const PieceSprite: React.FC<PieceSpriteProps> = ({
  uid,
  square,
  moveSeq,
  slideDelta,
  justDropped = false,
  color,
  type,
  isFlipped,
  tiltDeg,
  isSelected = false,
  isHoveredPlayable = false,
  isHiddenDuringDrag = false,
  onRegisterImg,
}) => {
  const spriteCode = `${color}${type.toUpperCase()}`;
  const lastElRef = React.useRef<HTMLImageElement | null>(null);

  const handleImgRef = useCallback(
    (el: HTMLImageElement | null) => {
      const prev = lastElRef.current;
      lastElRef.current = el;
      onRegisterImg?.(square, el, prev);
    },
    [onRegisterImg, square]
  );

  return (
    <motion.div
      key={`${uid}-m${moveSeq}`}
      initial={
        slideDelta
          ? {
              x: `${slideDelta.cols * 100}%`,
              y: `${slideDelta.rows * 100}%`,
            }
          : false
      }
      animate={{ x: '0%', y: '0%' }}
      transition={{
        type: 'spring',
        stiffness: 470,
        damping: 33,
        mass: 0.66,
      }}
      className={`preserve-3d pointer-events-none absolute inset-0 select-none ${
        isHiddenDuringDrag ? 'invisible' : 'visible'
      }`}
    >
      {/* Synchronized counter-rotation in Z around the square center so the piece always faces the player */}
      <motion.div
        initial={false}
        animate={{ rotateZ: isFlipped ? -180 : 0 }}
        transition={{ duration: FLIP_DURATION, ease: FLIP_EASE }}
        style={{ transformOrigin: '50% 50%' }}
        className="preserve-3d pointer-events-none absolute inset-0"
      >
        {/* Flat contact shadow lying directly on the board plane (NOT counter-rotated in X) */}
        <motion.div
          initial={false}
          animate={{
            scaleX: isSelected ? 0.72 : isHoveredPlayable ? 0.92 : 1,
            scaleY: isSelected ? 0.68 : isHoveredPlayable ? 0.9 : 1,
            opacity: isSelected ? 0.25 : isHoveredPlayable ? 0.45 : 0.56,
          }}
          transition={{ duration: 0.15 }}
          style={{
            transform: 'translate3d(-50%, 0, 1px)',
          }}
          className={`pointer-events-none absolute bottom-[10%] left-1/2 h-[23%] w-[64%] rounded-full bg-black/85 transition-[filter] duration-150 ${
            isSelected ? 'blur-[3px]' : 'blur-[1.5px]'
          }`}
        />

        {/* Upright 2.5D Standee: counter-rotated in X (-tiltDeg) from its bottom pedestal anchor */}
        <div
          style={{
            height: '132%',
            transformOrigin: 'bottom center',
            transform: `translate3d(0, 0, ${isSelected ? 7 : 2}px) rotateX(${-tiltDeg}deg)`,
          }}
          className="preserve-3d pointer-events-none absolute inset-x-0 bottom-[13%] flex flex-col items-center justify-end transition-transform duration-150"
        >
          <motion.img
            ref={handleImgRef}
            src={`/sprites/${spriteCode}.svg`}
            alt={spriteCode}
            draggable={false}
            initial={
              justDropped
                ? { y: -10, scale: 1.07 }
                : slideDelta
                  ? { y: -6, scale: 1.03 }
                  : false
            }
            animate={{
              y: isSelected ? -9 : isHoveredPlayable ? -3 : 0,
              scale: isSelected ? 1.06 : isHoveredPlayable ? 1.02 : 1,
            }}
            transition={{
              y: { type: 'spring', stiffness: 500, damping: 26 },
              scale: { type: 'spring', stiffness: 500, damping: 26 },
            }}
            className="pixelated pointer-events-none h-full w-auto max-w-none object-contain"
          />
        </div>
      </motion.div>
    </motion.div>
  );
};
