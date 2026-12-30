import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Clock, Swords, LogIn, Sparkles } from 'lucide-react';
import { PreferredColor } from '../types';
import { soundManager } from '../utils/soundManager';
import { LanguageToggle, useLanguage } from '../utils/i18n';

interface LobbyProps {
  connected: boolean;
  creating: boolean;
  errorMsg: string | null;
  onCreateRoom: (preferredColor: PreferredColor, timeControl: number | null) => void;
  onJoinRoom: (roomId: string) => void;
}

function extractRoomCode(input: string): string {
  const trimmed = input.trim();
  const urlMatch = trimmed.match(/\/room\/([A-Za-z0-9]{4,8})/i);
  if (urlMatch) {
    return urlMatch[1].toUpperCase();
  }
  return trimmed.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
}

export const Lobby: React.FC<LobbyProps> = ({
  connected,
  creating,
  errorMsg,
  onCreateRoom,
  onJoinRoom,
}) => {
  const { t, translateError } = useLanguage();
  const [preferredColor, setPreferredColor] = useState<PreferredColor>('random');
  const [timeControl, setTimeControl] = useState<number | null>(600);
  const [joinCode, setJoinCode] = useState('');

  const colorChoices: { id: PreferredColor; label: string; sprite?: string }[] = [
    { id: 'w', label: t.white, sprite: '/sprites/wK.svg' },
    { id: 'random', label: t.random },
    { id: 'b', label: t.black, sprite: '/sprites/bK.svg' },
  ];

  const timeChoices: { label: string; seconds: number | null; desc: string }[] = [
    { label: t.unlimited, seconds: null, desc: t.casual },
    { label: `5 ${t.minUnit}`, seconds: 300, desc: t.blitz },
    { label: `10 ${t.minUnit}`, seconds: 600, desc: t.rapid },
    { label: `15 ${t.minUnit}`, seconds: 900, desc: t.classical },
  ];

  const translatedError = translateError(errorMsg);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractRoomCode(joinCode);
    if (code.length < 4) return;
    soundManager.play('select');
    onJoinRoom(code);
  };

  return (
    <div className="relative mx-auto flex min-h-screen w-full max-w-4xl flex-col items-center justify-center px-4 py-10">
      {/* Top-Right Language Switcher */}
      <div className="absolute right-4 top-4 sm:right-6 sm:top-6">
        <LanguageToggle />
      </div>

      {/* Hero Header with Hi-Bit 2.5D Sprites Showcase */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="mb-8 flex flex-col items-center text-center"
      >
        <div className="mb-3 flex items-end gap-3">
          <motion.img
            src="/sprites/wN.svg"
            alt={t.knight}
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
            className="pixelated h-16 w-auto drop-shadow-[0_6px_8px_rgba(0,0,0,0.6)] sm:h-20"
          />
          <motion.img
            src="/sprites/wK.svg"
            alt={t.white}
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: 0.3 }}
            className="pixelated h-20 w-auto drop-shadow-[0_8px_12px_rgba(230,180,80,0.28)] sm:h-24"
          />
          <motion.img
            src="/sprites/bQ.svg"
            alt={t.queen}
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
            className="pixelated h-20 w-auto drop-shadow-[0_8px_12px_rgba(0,0,0,0.65)] sm:h-24"
          />
          <motion.img
            src="/sprites/bR.svg"
            alt={t.rook}
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut', delay: 0.9 }}
            className="pixelated h-16 w-auto drop-shadow-[0_6px_8px_rgba(0,0,0,0.6)] sm:h-20"
          />
        </div>

        <h1 className="font-pixel text-3xl tracking-wider text-[#f5ebd6] drop-shadow-[0_4px_0_#0e0b12] sm:text-5xl">
          CHESS<span className="text-[#e6b450]">INOM</span>
        </h1>
      </motion.div>

      {translatedError && (
        <div className="mb-6 w-full max-w-xl border-2 border-[#e03131] bg-[#36151a] px-4 py-2.5 text-center font-pixel text-xs text-[#ffa8a8]">
          {translatedError}
        </div>
      )}

      {/* Two-Column Action Cards: Create Room & Join Room */}
      <div className="grid w-full gap-6 md:grid-cols-[1.25fr_0.9fr]">
        {/* Create Room Card */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.05 }}
          className="border-2 border-[#6b4730] bg-[#201b27] p-6 shadow-pixel-lg"
        >
          <div className="mb-5 flex items-center gap-2 border-b border-[#332b3e] pb-3">
            <Swords className="h-5 w-5 text-[#e6b450]" />
            <h2 className="font-pixel text-sm uppercase tracking-wider text-[#f3ebd8]">
              {t.createNewRoom}
            </h2>
          </div>

          {/* Color Selection */}
          <div className="mb-5">
            <label className="mb-2 block font-pixel text-[11px] uppercase text-[#b5a998]">
              {t.chooseSide}
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {colorChoices.map((choice) => {
                const selected = preferredColor === choice.id;
                return (
                  <button
                    key={choice.id}
                    type="button"
                    onClick={() => {
                      soundManager.play('select');
                      setPreferredColor(choice.id);
                    }}
                    className={`flex flex-col items-center justify-end border-2 px-2 pb-2.5 pt-3 transition-all ${
                      selected
                        ? 'border-[#e6b450] bg-[#2c2436] shadow-[0_3px_0_0_#7c5611]'
                        : 'border-[#382f44] bg-[#16121b] hover:border-[#5b4d6e]'
                    }`}
                  >
                    {choice.sprite ? (
                      <img
                        src={choice.sprite}
                        alt={choice.label}
                        className="pixelated mb-1.5 h-12 w-auto object-contain"
                      />
                    ) : (
                      <div className="mb-1.5 flex h-12 items-center justify-center">
                        <img
                          src="/sprites/wP.svg"
                          alt=""
                          className="pixelated -mr-1.5 h-10 w-auto"
                        />
                        <Sparkles className="z-10 h-4 w-4 text-[#e6b450]" />
                        <img
                          src="/sprites/bP.svg"
                          alt=""
                          className="pixelated -ml-1.5 h-10 w-auto"
                        />
                      </div>
                    )}
                    <span
                      className={`font-pixel text-[10px] ${
                        selected ? 'text-[#ffd978]' : 'text-[#c9beb0]'
                      }`}
                    >
                      {choice.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Time Control Selection */}
          <div className="mb-6">
            <label className="mb-2 flex items-center gap-1.5 font-pixel text-[11px] uppercase text-[#b5a998]">
              <Clock className="h-3.5 w-3.5 text-[#e6b450]" />
              {t.timeControl}
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {timeChoices.map((tc) => {
                const selected = timeControl === tc.seconds;
                return (
                  <button
                    key={String(tc.seconds)}
                    type="button"
                    onClick={() => {
                      soundManager.play('select');
                      setTimeControl(tc.seconds);
                    }}
                    className={`flex flex-col items-center border-2 px-2 py-2.5 transition-all ${
                      selected
                        ? 'border-[#e6b450] bg-[#2c2436] text-[#ffd978]'
                        : 'border-[#382f44] bg-[#16121b] text-[#c9beb0] hover:border-[#5b4d6e]'
                    }`}
                  >
                    <span className="font-pixel text-[11px]">{tc.label}</span>
                    <span className="mt-0.5 text-[10px] text-[#8b8096]">
                      {tc.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={!connected || creating}
            onClick={() => {
              soundManager.play('move');
              onCreateRoom(preferredColor, timeControl);
            }}
            className="w-full border-2 border-[#ffd978] bg-[#d49b2a] py-3.5 font-pixel text-xs uppercase tracking-wider text-[#18141c] shadow-[0_5px_0_0_#75500e] transition-all hover:bg-[#e5ad3b] active:translate-y-1 active:shadow-[0_2px_0_0_#75500e] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {creating
              ? t.creatingRoom
              : !connected
                ? t.connectingServer
                : t.createRoomBtn}
          </button>
        </motion.section>

        {/* Join Room Card */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.12 }}
          className="flex flex-col justify-between border-2 border-[#433852] bg-[#1e1925] p-6 shadow-pixel-lg"
        >
          <div>
            <div className="mb-5 flex items-center gap-2 border-b border-[#332b3e] pb-3">
              <LogIn className="h-5 w-5 text-[#a78bfa]" />
              <h2 className="font-pixel text-sm uppercase tracking-wider text-[#f3ebd8]">
                {t.joinWithCode}
              </h2>
            </div>

            <p className="mb-4 text-xs leading-relaxed text-[#a89d8e]">
              {t.joinDescription}
            </p>

            <form onSubmit={handleJoinSubmit} className="flex flex-col gap-3">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder={t.codePlaceholder}
                maxLength={64}
                className="w-full border-2 border-[#453a54] bg-[#130f18] px-4 py-3 text-center font-pixel text-lg uppercase tracking-[0.22em] text-[#ffd978] placeholder:text-[#554b63] focus:border-[#e6b450] focus:outline-none"
              />

              <button
                type="submit"
                disabled={extractRoomCode(joinCode).length < 4}
                className="w-full border-2 border-[#786691] bg-[#2e263b] py-3 font-pixel text-xs uppercase tracking-wider text-[#f3ebd8] shadow-[0_4px_0_0_#141019] transition-all hover:border-[#a78bfa] hover:bg-[#3a304a] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t.enterRoomBtn}
              </button>
            </form>
          </div>

          <div className="mt-6 border-t border-[#2f273a] pt-4 text-[11px] text-[#857a91]">
            <div className="flex items-center justify-between">
              <span>{t.serverStatus}</span>
              <span className="flex items-center gap-1.5 font-pixel text-[10px]">
                <span
                  className={`h-2 w-2 ${
                    connected ? 'bg-[#4ade80]' : 'animate-pulse bg-[#f59e0b]'
                  }`}
                />
                {connected ? t.online : t.connecting}
              </span>
            </div>
            <p className="mt-1.5 text-[10px] text-[#6d6378]">{t.lobbyFeatures}</p>
          </div>
        </motion.section>
      </div>
    </div>
  );
};
