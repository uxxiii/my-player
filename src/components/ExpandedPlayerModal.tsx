import React, { useState } from 'react';
import {
  ChevronDown,
  Heart,
  Mic2,
  Music,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { formatDuration } from '../lib/format';
import { SyncedLyricsView } from './SyncedLyricsView';

export const ExpandedPlayerModal: React.FC = () => {
  const {
    playerState,
    isExpandedPlayerOpen,
    setExpandedPlayerOpen,
    togglePlayPause,
    nextTrack,
    previousTrack,
    setCurrentTime,
    toggleShuffle,
    cycleRepeatMode,
    likedTracks,
    toggleLikeTrack,
  } = useMusic();

  const [showLyrics, setShowLyrics] = useState(true);
  const track = playerState.currentTrack;

  if (!isExpandedPlayerOpen || !track) return null;

  const duration = playerState.duration || track.duration || 0;
  const progressPercent = duration > 0 ? Math.min((playerState.currentTime / duration) * 100, 100) : 0;
  const isLiked = likedTracks.some((item) => item.id === track.id);

  const handleSeek = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setCurrentTime(ratio * duration);
  };

  return (
    <div className="fixed inset-0 z-[70] flex flex-col overflow-hidden bg-black text-white">
      {track.imageUrl && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src={track.imageUrl}
            alt=""
            className="h-full w-full scale-125 object-cover opacity-30 blur-[90px] saturate-150"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-black/70 to-black" />
        </div>
      )}

      <div className="relative z-10 flex items-center justify-between px-6 py-5 md:px-10">
        <button
          type="button"
          onClick={() => setExpandedPlayerOpen(false)}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
          title="Close"
        >
          <ChevronDown size={20} />
        </button>

        <p className="max-w-xs truncate text-xs font-bold text-white/80">{track.album}</p>

        <button
          type="button"
          onClick={() => setShowLyrics((prev) => !prev)}
          className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
            showLyrics ? 'bg-[#1ED760] text-black' : 'bg-white/10 text-white hover:bg-white/20'
          }`}
        >
          <Mic2 size={14} />
          <span>Lyrics</span>
        </button>
      </div>

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col items-center justify-center gap-10 px-6 pb-10 lg:flex-row lg:gap-16">
        <div className="flex w-full max-w-md flex-col items-center">
          <div className="aspect-square w-full max-w-[360px] overflow-hidden rounded-2xl bg-[#181818] shadow-2xl">
            {track.imageUrl ? (
              <img src={track.imageUrl} alt={track.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#A7A7A7]">
                <Music size={64} />
              </div>
            )}
          </div>

          <div className="mt-6 flex w-full items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="font-display truncate text-2xl font-extrabold tracking-tight text-white">
                {track.title}
              </h1>
              <p className="mt-0.5 truncate text-sm text-[#B3B3B3]">{track.artist}</p>
            </div>
            <button
              type="button"
              onClick={() => toggleLikeTrack(track)}
              className={`mt-1 shrink-0 p-1.5 ${
                isLiked ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
              }`}
            >
              <Heart size={22} fill={isLiked ? 'currentColor' : 'none'} />
            </button>
          </div>

          <div className="mt-5 w-full">
            <div onClick={handleSeek} className="group flex h-4 cursor-pointer items-center">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-white group-hover:bg-[#1ED760]"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
            <div className="mt-1 flex justify-between text-xs tabular-nums text-[#B3B3B3]">
              <span>{formatDuration(playerState.currentTime)}</span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="mt-5 flex items-center gap-6">
            <button
              type="button"
              onClick={toggleShuffle}
              className={playerState.isShuffled ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'}
            >
              <Shuffle size={20} />
            </button>
            <button type="button" onClick={previousTrack} className="text-white/90 hover:text-white">
              <SkipBack size={26} fill="currentColor" />
            </button>
            <button
              type="button"
              onClick={togglePlayPause}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black shadow-xl transition-transform hover:scale-105"
            >
              {playerState.isPlaying ? (
                <Pause size={24} fill="currentColor" />
              ) : (
                <Play size={24} fill="currentColor" className="ml-0.5" />
              )}
            </button>
            <button type="button" onClick={nextTrack} className="text-white/90 hover:text-white">
              <SkipForward size={26} fill="currentColor" />
            </button>
            <button
              type="button"
              onClick={cycleRepeatMode}
              className={playerState.repeatMode !== 'off' ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'}
            >
              {playerState.repeatMode === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
            </button>
          </div>
        </div>

        {showLyrics && (
          <div className="flex h-[58vh] w-full max-w-xl flex-col rounded-2xl bg-black/45 px-7 py-5 backdrop-blur-xl lg:h-[72vh]">
            <div className="min-h-0 flex-1 overflow-y-auto pr-2 no-scrollbar">
              <SyncedLyricsView variant="fullscreen" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
