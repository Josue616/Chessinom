import { MoveRecord } from '../types';

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_SORT_ORDER: Record<string, number> = {
  q: 1,
  r: 2,
  b: 3,
  n: 4,
  p: 5,
};

export interface MaterialSummary {
  /** Enemy pieces captured by White (so these are Black sprites: bP, bN, etc.) */
  capturedByWhite: string[];
  /** Enemy pieces captured by Black (so these are White sprites: wP, wN, etc.) */
  capturedByBlack: string[];
  /** Net material score for White minus Black (e.g. +3 means White leads by 3, -2 means Black leads by 2) */
  netWhiteAdvantage: number;
}

export function calculateMaterial(fen: string, historyUpToPly: MoveRecord[]): MaterialSummary {
  const capturedByWhite: string[] = [];
  const capturedByBlack: string[] = [];

  for (const move of historyUpToPly) {
    if (move.captured) {
      if (move.color === 'w') {
        capturedByWhite.push(move.captured.toLowerCase());
      } else {
        capturedByBlack.push(move.captured.toLowerCase());
      }
    }
  }

  const sortFn = (a: string, b: string) =>
    (PIECE_SORT_ORDER[a] ?? 9) - (PIECE_SORT_ORDER[b] ?? 9);
  capturedByWhite.sort(sortFn);
  capturedByBlack.sort(sortFn);

  // Compute live board material from FEN placement field (accurately reflects pawn promotions)
  const boardPart = fen.split(' ')[0] ?? '';
  let whitePoints = 0;
  let blackPoints = 0;

  for (const ch of boardPart) {
    if (ch === '/' || (ch >= '1' && ch <= '8')) continue;
    const lower = ch.toLowerCase();
    const val = PIECE_VALUES[lower] ?? 0;
    if (ch === ch.toUpperCase()) {
      whitePoints += val;
    } else {
      blackPoints += val;
    }
  }

  return {
    capturedByWhite,
    capturedByBlack,
    netWhiteAdvantage: whitePoints - blackPoints,
  };
}
