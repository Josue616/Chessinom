import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { GameEndReason } from '../types';
import { soundManager } from './soundManager';

export type Language = 'es' | 'en';

const LANG_STORAGE_KEY = 'chessinom_lang';

const SERVER_ERROR_EN_MAP: Record<string, string> = {
  'Código de sala inválido.': 'Invalid room code.',
  'La sala no existe o ha expirado.': 'Room does not exist or has expired.',
  'Sala no encontrada.': 'Room not found.',
  'Esperando al segundo jugador.': 'Waiting for the second player.',
  'La partida ya ha terminado.': 'The game has already ended.',
  'Los espectadores no pueden mover piezas.': 'Spectators cannot move pieces.',
  'No es tu turno.': 'It is not your turn.',
  'Se agotó tu tiempo.': 'Your time ran out.',
  'Movimiento ilegal.': 'Illegal move.',
  'Datos de movimiento incompletos.': 'Incomplete move data.',
  'Error al crear la sala.': 'Failed to create room.',
  'No se pudo crear la sala.': 'Could not create the room.',
  'No se pudo unir a la sala.': 'Could not join the room.',
};

const TRANSLATIONS = {
  es: {
    // Common
    white: 'Blancas',
    black: 'Negras',
    random: 'Aleatorio',
    you: 'TÚ',
    lobby: 'Lobby',
    room: 'Sala',
    copyLink: 'Copiar enlace',
    copyLinkShort: 'Copiar link',
    copied: '¡Copiado!',
    copyCodeTitle: 'Copiar código',
    backToLobby: 'Volver al Lobby',
    connectingToRoom: (id: string) => `Conectando a la sala ${id}...`,
    loadingRoom: 'Cargando sala...',
    switchLangTitle: 'Cambiar idioma (ES / EN)',

    // Lobby
    createNewRoom: 'Crear Nueva Sala',
    chooseSide: '1. Elige tu bando',
    timeControl: '2. Control de tiempo',
    unlimited: 'Sin límite',
    casual: 'Casual',
    blitz: 'Blitz',
    rapid: 'Rápida',
    classical: 'Clásica',
    minUnit: 'min',
    creatingRoom: 'Creando Sala...',
    connectingServer: 'Conectando al servidor...',
    createRoomBtn: 'Crear Sala y Obtener Enlace',
    joinWithCode: 'Unirse con Código',
    joinDescription:
      'Ingresa el código de 4 a 6 caracteres que te compartió tu amigo (o pega el enlace completo de la sala).',
    codePlaceholder: 'Ej. K7P9',
    enterRoomBtn: 'Entrar a la Sala',
    serverStatus: 'Estado del servidor:',
    online: 'ONLINE',
    connecting: 'CONECTANDO',
    lobbyFeatures:
      'Reglas FIDE oficiales • Modo espectador automático • Reconexión instantánea.',

    // Waiting overlay & room status
    waitingOpponent: 'Esperando a tu rival...',
    waitingSubtitle: 'Comparte el código o enlace para empezar al instante.',
    statusPlaying: 'En juego',
    statusWaiting: 'Esperando',
    statusFinished: 'Finalizada',
    spectatorShort: 'ESP',
    spectatorsTitle: 'Espectadores',

    // Player strip
    onlineLabel: 'En línea',
    openSeat: 'Libre',
    reconnecting: 'Reconectando',
    winnerTag: 'Ganador',
    drawTag: 'Tablas',
    finishedTag: 'Finalizada',
    checkTag: '¡JAQUE!',
    yourTurnTag: 'TU TURNO',
    opponentTurnTag: 'TURNO RIVAL',
    noCaptures: 'Sin capturas',

    // Move history
    historyTitle: (count: number) => `Historial (${count})`,
    moveHistoryDrawerTitle: 'Historial de Jugadas',
    viewingMove: (cur: number, total: number) => `Turno ${cur}/${total}`,
    backToLive: 'Vivo →',
    noMovesYet: 'Sin movimientos aún.',
    goStart: 'Ir al inicio',
    prevMove: 'Jugada anterior (←)',
    nextMove: 'Jugada siguiente (→)',
    goLive: 'Ir al presente',

    // Draw & Resign & Quick Controls
    opponentOffersDraw: 'Tu rival ofrece tablas',
    acceptDrawQuestion: '¿Aceptas tablas?',
    accept: 'Aceptar',
    decline: 'Rechazar',
    resignConfirm: '¿Rendirse?',
    yes: 'Sí',
    no: 'No',
    openHistoryTitle: 'Abrir historial de movimientos',
    unmuteTitle: 'Activar efectos de sonido',
    muteTitle: 'Silenciar efectos de sonido',
    mutedLabel: 'Mudo',
    sfxLabel: 'SFX',
    flipTitle: 'Girar tablero 180°',
    rematchShort: 'Revancha',
    drawSentTitle: 'Oferta de tablas enviada',
    offerDrawTitle: 'Ofrecer tablas al rival',
    drawSentLabel: 'Enviada',
    drawLabel: 'Tablas',
    resignLabel: 'Rendirse',

    // Promotion modal
    promotionTitle: 'Coronación de Peón',
    promotionSubtitle: 'Elige la pieza para promocionar',
    queen: 'Dama',
    rook: 'Torre',
    bishop: 'Alfil',
    knight: 'Caballo',
    cancel: 'Cancelar',

    // Game Over modal
    victoryHeadline: '¡Victoria!',
    defeatHeadline: 'Derrota',
    drawHeadline: '¡Empate!',
    whiteWinsHeadline: '¡Ganan Blancas!',
    blackWinsHeadline: '¡Ganan Negras!',
    whiteWinsSub: 'Las piezas Blancas se llevan la partida.',
    blackWinsSub: 'Las piezas Negras se llevan la partida.',
    drawSub: 'Ningún bando cede — partida en tablas.',
    waitingRematch: (votes: number) => `Esperando rival (${votes}/2)...`,
    acceptRematchBtn: '¡Aceptar Revancha! (Colores invertidos)',
    requestRematchBtn: 'Pedir Revancha',
    inspectBoardBtn: 'Revisar Tablero',
    goLobbyBtn: 'Ir al Lobby',
    reasons: {
      checkmate: 'Jaque Mate',
      stalemate: 'Tablas por Rey Ahogado',
      repetition: 'Tablas por Triple Repetición',
      insufficient_material: 'Tablas por Material Insuficiente',
      fifty_move_rule: 'Tablas por Regla de 50 Jugadas',
      agreement: 'Tablas por Acuerdo Mutuo',
      resignation: 'Victoria por Rendición',
      timeout: 'Tiempo Agotado',
      draw: 'Partida en Tablas',
      default: 'Partida Finalizada',
    } as Record<string, string>,

    // Background tab alert title
    tabYourTurn: '● Tu turno · Chessinom',
    tabCheck: '● ¡Jaque! · Chessinom',
  },
  en: {
    // Common
    white: 'White',
    black: 'Black',
    random: 'Random',
    you: 'YOU',
    lobby: 'Lobby',
    room: 'Room',
    copyLink: 'Copy link',
    copyLinkShort: 'Copy link',
    copied: 'Copied!',
    copyCodeTitle: 'Copy code',
    backToLobby: 'Back to Lobby',
    connectingToRoom: (id: string) => `Connecting to room ${id}...`,
    loadingRoom: 'Loading room...',
    switchLangTitle: 'Switch language (ES / EN)',

    // Lobby
    createNewRoom: 'Create New Room',
    chooseSide: '1. Choose your side',
    timeControl: '2. Time control',
    unlimited: 'Unlimited',
    casual: 'Casual',
    blitz: 'Blitz',
    rapid: 'Rapid',
    classical: 'Classical',
    minUnit: 'min',
    creatingRoom: 'Creating Room...',
    connectingServer: 'Connecting to server...',
    createRoomBtn: 'Create Room & Get Link',
    joinWithCode: 'Join with Code',
    joinDescription:
      'Enter the 4 to 6 character code shared by your friend (or paste the full room link).',
    codePlaceholder: 'e.g. K7P9',
    enterRoomBtn: 'Join Room',
    serverStatus: 'Server status:',
    online: 'ONLINE',
    connecting: 'CONNECTING',
    lobbyFeatures:
      'Official FIDE rules • Automatic spectator mode • Instant reconnection.',

    // Waiting overlay & room status
    waitingOpponent: 'Waiting for opponent...',
    waitingSubtitle: 'Share the room code or link to start playing right away.',
    statusPlaying: 'Playing',
    statusWaiting: 'Waiting',
    statusFinished: 'Finished',
    spectatorShort: 'SPEC',
    spectatorsTitle: 'Spectators',

    // Player strip
    onlineLabel: 'Online',
    openSeat: 'Open',
    reconnecting: 'Reconnecting',
    winnerTag: 'Winner',
    drawTag: 'Draw',
    finishedTag: 'Finished',
    checkTag: 'CHECK!',
    yourTurnTag: 'YOUR TURN',
    opponentTurnTag: 'OPPONENT',
    noCaptures: 'No captures',

    // Move history
    historyTitle: (count: number) => `History (${count})`,
    moveHistoryDrawerTitle: 'Move History',
    viewingMove: (cur: number, total: number) => `Move ${cur}/${total}`,
    backToLive: 'Live →',
    noMovesYet: 'No moves yet.',
    goStart: 'Go to start',
    prevMove: 'Previous move (←)',
    nextMove: 'Next move (→)',
    goLive: 'Go to live',

    // Draw & Resign & Quick Controls
    opponentOffersDraw: 'Opponent offers a draw',
    acceptDrawQuestion: 'Accept draw?',
    accept: 'Accept',
    decline: 'Decline',
    resignConfirm: 'Resign?',
    yes: 'Yes',
    no: 'No',
    openHistoryTitle: 'Open move history',
    unmuteTitle: 'Unmute sound effects',
    muteTitle: 'Mute sound effects',
    mutedLabel: 'Muted',
    sfxLabel: 'SFX',
    flipTitle: 'Flip board 180°',
    rematchShort: 'Rematch',
    drawSentTitle: 'Draw offer sent',
    offerDrawTitle: 'Offer draw to opponent',
    drawSentLabel: 'Sent',
    drawLabel: 'Draw',
    resignLabel: 'Resign',

    // Promotion modal
    promotionTitle: 'Pawn Promotion',
    promotionSubtitle: 'Choose a piece to promote to',
    queen: 'Queen',
    rook: 'Rook',
    bishop: 'Bishop',
    knight: 'Knight',
    cancel: 'Cancel',

    // Game Over modal
    victoryHeadline: 'Victory!',
    defeatHeadline: 'Defeat',
    drawHeadline: 'Draw!',
    whiteWinsHeadline: 'White Wins!',
    blackWinsHeadline: 'Black Wins!',
    whiteWinsSub: 'White takes the match.',
    blackWinsSub: 'Black takes the match.',
    drawSub: 'Neither side yields — drawn game.',
    waitingRematch: (votes: number) => `Waiting for opponent (${votes}/2)...`,
    acceptRematchBtn: 'Accept Rematch! (Colors swapped)',
    requestRematchBtn: 'Request Rematch',
    inspectBoardBtn: 'Inspect Board',
    goLobbyBtn: 'Back to Lobby',
    reasons: {
      checkmate: 'Checkmate',
      stalemate: 'Draw by Stalemate',
      repetition: 'Draw by Threefold Repetition',
      insufficient_material: 'Draw by Insufficient Material',
      fifty_move_rule: 'Draw by 50-Move Rule',
      agreement: 'Draw by Agreement',
      resignation: 'Victory by Resignation',
      timeout: 'Time Expired',
      draw: 'Drawn Game',
      default: 'Game Over',
    } as Record<string, string>,

    // Background tab alert title
    tabYourTurn: '● Your turn · Chessinom',
    tabCheck: '● Check! · Chessinom',
  },
} as const;

export type Translations = (typeof TRANSLATIONS)['es'] | (typeof TRANSLATIONS)['en'];

interface LanguageContextValue {
  lang: Language;
  t: Translations;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  translateReason: (reason: GameEndReason) => string;
  translateError: (msg: string | null) => string | null;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function getInitialLanguage(): Language {
  if (typeof window === 'undefined') return 'es';
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'en' || saved === 'es') return saved;
  } catch {
    // ignore storage error
  }
  return 'es';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    soundManager.play('select');
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    soundManager.play('select');
    setLangState((prev) => (prev === 'es' ? 'en' : 'es'));
  }, []);

  const t = TRANSLATIONS[lang];

  const translateReason = useCallback(
    (reason: GameEndReason) => {
      if (!reason) return t.reasons.default;
      return t.reasons[reason] ?? t.reasons.default;
    },
    [t]
  );

  const translateError = useCallback(
    (msg: string | null) => {
      if (!msg) return null;
      if (lang === 'en') {
        return SERVER_ERROR_EN_MAP[msg] ?? msg;
      }
      return msg;
    },
    [lang]
  );

  return (
    <LanguageContext.Provider
      value={{ lang, t, setLang, toggleLang, translateReason, translateError }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}

export const LanguageToggle: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { lang, setLang, toggleLang, t } = useLanguage();

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleLang}
        title={t.switchLangTitle}
        className="flex h-[38px] min-w-[40px] items-center justify-center border border-[#3a3047] bg-[#16121c] px-2 font-pixel text-[10px] uppercase text-[#e6b450] transition-colors hover:border-[#e6b450] hover:text-[#ffd978]"
      >
        {lang.toUpperCase()}
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label={t.switchLangTitle}
      className="inline-flex min-h-[40px] items-center border border-[#3a3047] bg-[#16121c] p-0.5"
    >
      <button
        type="button"
        onClick={() => setLang('es')}
        className={`min-h-[34px] px-2.5 font-pixel text-[10px] transition-colors ${
          lang === 'es'
            ? 'bg-[#e6b450] text-[#18141c]'
            : 'text-[#a89d8e] hover:text-[#f3ebd8]'
        }`}
      >
        ES
      </button>
      <button
        type="button"
        onClick={() => setLang('en')}
        className={`min-h-[34px] px-2.5 font-pixel text-[10px] transition-colors ${
          lang === 'en'
            ? 'bg-[#e6b450] text-[#18141c]'
            : 'text-[#a89d8e] hover:text-[#f3ebd8]'
        }`}
      >
        EN
      </button>
    </div>
  );
};
