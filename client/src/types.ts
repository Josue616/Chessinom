export type PlayerColor = 'w' | 'b';
export type PlayerRole = PlayerColor | 'spectator';
export type PreferredColor = 'w' | 'b' | 'random';
export type RoomStatus = 'waiting' | 'playing' | 'finished';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type GameEndReason =
  | 'checkmate'
  | 'stalemate'
  | 'repetition'
  | 'insufficient_material'
  | 'fifty_move_rule'
  | 'draw'
  | 'resignation'
  | 'agreement'
  | 'timeout'
  | null;

export interface MoveRecord {
  ply: number;
  san: string;
  from: string;
  to: string;
  color: PlayerColor;
  piece: string;
  captured?: string;
  promotion?: string;
  flags: string;
  fenAfter: string;
}

export interface ClockState {
  w: number | null;
  b: number | null;
  initialMs: number | null;
}

export interface RoomStateSnapshot {
  roomId: string;
  fen: string;
  pgn: string;
  history: MoveRecord[];
  turn: PlayerColor;
  lastMove: { from: string; to: string } | null;
  inCheck: boolean;
  status: RoomStatus;
  winner: PlayerColor | 'draw' | null;
  endReason: GameEndReason;
  clocks: ClockState;
  playersConnected: {
    w: boolean;
    b: boolean;
  };
  seatsFilled: {
    w: boolean;
    b: boolean;
  };
  spectatorCount: number;
  drawOfferFrom: PlayerColor | null;
  rematchVotes: PlayerColor[];
}

export interface MoveAppliedPayload {
  move: MoveRecord;
  captured: boolean;
  capturedPiece?: string;
  isCastle: boolean;
  isCheck: boolean;
  isPromotion: boolean;
  isGameOver: boolean;
  fen: string;
}
