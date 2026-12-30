import React from 'react';
import { ClockState, PlayerColor, PlayerRole, RoomStateSnapshot } from '../types';
import { MaterialSummary } from '../utils/material';
import { useLanguage } from '../utils/i18n';

interface PlayerStripProps {
  side: PlayerColor;
  role: PlayerRole;
  roomState: RoomStateSnapshot;
  displayClocks: ClockState;
  material: MaterialSummary;
  inCheck: boolean;
  compact?: boolean;
}

export function formatChessClock(ms: number | null): { text: string; isUrgent: boolean } {
  if (ms === null) {
    return { text: '∞', isUrgent: false };
  }
  const clamped = Math.max(0, ms);
  const isUrgent = clamped > 0 && clamped < 30_000;

  if (clamped < 30_000) {
    const totalTenths = Math.floor(clamped / 100);
    const secs = Math.floor(totalTenths / 10);
    const tenths = totalTenths % 10;
    const mins = Math.floor(secs / 60);
    const remSecs = secs % 60;
    return {
      text: `${mins}:${String(remSecs).padStart(2, '0')}.${tenths}`,
      isUrgent,
    };
  }

  const totalSecs = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return {
    text: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    isUrgent: false,
  };
}

/**
 * Fixed-height player HUD card with tabular-nums clock and single-line overflow-locked
 * captured pieces tray. Guaranteed 0px vertical shift across turn/check/capture updates.
 */
export const PlayerStrip: React.FC<PlayerStripProps> = ({
  side,
  role,
  roomState,
  displayClocks,
  material,
  inCheck,
  compact = false,
}) => {
  const { t } = useLanguage();
  const isMe = role === side;
  const isTurn = roomState.status === 'playing' && roomState.turn === side;
  const isCheckedNow = isTurn && inCheck;
  const connected = roomState.playersConnected[side];
  const filled = roomState.seatsFilled[side];

  const capturedList =
    side === 'w' ? material.capturedByWhite : material.capturedByBlack;
  const capturedColorPrefix = side === 'w' ? 'b' : 'w';
  const advantage =
    side === 'w' ? material.netWhiteAdvantage : -material.netWhiteAdvantage;
  const clock = formatChessClock(displayClocks[side]);

  let statusText: string = t.onlineLabel;
  let statusClass = 'text-[#95899e] bg-transparent border-transparent';

  if (!filled) {
    statusText = t.openSeat;
    statusClass = 'text-[#7c7187] bg-transparent border-transparent';
  } else if (!connected) {
    statusText = t.reconnecting;
    statusClass = 'text-[#fbbf24] bg-[#3b2a10] border-[#f59e0b]/50';
  } else if (roomState.status === 'finished') {
    if (roomState.winner === side) {
      statusText = t.winnerTag;
      statusClass = 'text-[#86efac] bg-[#163622] border-[#4ade80]/50';
    } else if (roomState.winner === 'draw') {
      statusText = t.drawTag;
      statusClass = 'text-[#fde68a] bg-[#332814] border-[#e6b450]/40';
    } else {
      statusText = t.finishedTag;
      statusClass = 'text-[#95899e] bg-transparent border-transparent';
    }
  } else if (isCheckedNow) {
    statusText = t.checkTag;
    statusClass = 'text-[#fecaca] bg-[#5c161e] border-[#f87171] animate-pulse';
  } else if (isTurn) {
    statusText = isMe ? t.yourTurnTag : t.opponentTurnTag;
    statusClass = 'text-[#fde68a] bg-[#382b14] border-[#e6b450]/60';
  }

  return (
    <div
      className={`flex w-full shrink-0 flex-col justify-between border-2 transition-colors ${
        compact ? 'h-[54px] px-2 py-1' : 'h-[66px] px-3 py-1.5'
      } ${
        isCheckedNow
          ? 'border-[#e03131] bg-[#291720]'
          : isTurn
            ? 'border-[#e6b450] bg-[#251f2d]'
            : 'border-[#352c40] bg-[#1d1824]'
      }`}
    >
      {/* Top Row: Fixed height avatar + name + fixed status slot + tabular clock */}
      <div className="flex h-[28px] items-center justify-between gap-2 overflow-hidden">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className={`relative flex shrink-0 items-center justify-center border border-[#453a54] bg-[#141019] ${
              compact ? 'h-6 w-6' : 'h-7 w-7'
            }`}
          >
            <img
              src={`/sprites/${side}K.svg`}
              alt={side === 'w' ? t.white : t.black}
              className={`pixelated w-auto object-contain ${compact ? 'h-5' : 'h-6'}`}
            />
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-2 w-2 border border-[#141019] ${
                !filled
                  ? 'bg-[#6b6375]'
                  : connected
                    ? 'bg-[#4ade80]'
                    : 'animate-pulse bg-[#f59e0b]'
              }`}
            />
          </div>

          <span
            className={`shrink-0 font-pixel text-[#f3ebd8] ${
              compact ? 'text-[10px]' : 'text-xs'
            }`}
          >
            {side === 'w' ? t.white : t.black}
          </span>

          {isMe && (
            <span className="shrink-0 border border-[#e6b450]/50 bg-[#e6b450]/15 px-1 py-0.2 font-pixel text-[8px] leading-tight text-[#e6b450]">
              {t.you}
            </span>
          )}

          <span
            className={`truncate border px-1.5 py-0.5 font-pixel text-[8px] uppercase leading-none ${statusClass}`}
          >
            {statusText}
          </span>
        </div>

        {/* Tabular-nums clock pill with constant minimum width */}
        <div
          className={`tabular-nums flex shrink-0 items-center justify-center border font-mono font-bold tracking-tight transition-colors ${
            compact
              ? 'h-[24px] min-w-[68px] px-1.5 text-xs'
              : 'h-[26px] min-w-[82px] px-2 text-sm'
          } ${
            displayClocks.initialMs === null
              ? 'border-[#2e2638] bg-[#141018] text-[#7c7288]'
              : clock.isUrgent && isTurn
                ? 'animate-pulse border-[#e03131] bg-[#421419] text-[#ff6b6b]'
                : isTurn
                  ? 'border-[#e6b450] bg-[#141018] text-[#fff6df]'
                  : 'border-[#332a3d] bg-[#141018] text-[#8f8499]'
          }`}
        >
          {clock.text}
        </div>
      </div>

      {/* Bottom Row: Strictly single-line fixed-height Captured Pieces Tray */}
      <div className="flex h-[18px] items-center justify-between gap-1 overflow-hidden border-t border-[#2c2436]/80 pt-0.5">
        <div className="flex min-w-0 flex-1 items-center overflow-hidden">
          {capturedList.length === 0 ? (
            <span className="truncate text-[9px] leading-none text-[#645a70]">
              {t.noCaptures}
            </span>
          ) : (
            capturedList.map((p, idx) => (
              <img
                key={`${p}-${idx}`}
                src={`/sprites/${capturedColorPrefix}${p.toUpperCase()}.svg`}
                alt={p}
                className={`pixelated w-auto shrink-0 object-contain ${
                  compact ? 'h-3.5' : 'h-4'
                } ${capturedList.length > 9 ? '-mr-1.5' : '-mr-1'}`}
              />
            ))
          )}
        </div>

        <span
          className={`tabular-nums shrink-0 border border-[#4a3f59] bg-[#141018] px-1 font-pixel text-[9px] leading-tight text-[#e6b450] ${
            advantage > 0 ? 'visible' : 'invisible'
          }`}
        >
          +{Math.max(0, advantage)}
        </span>
      </div>
    </div>
  );
};
