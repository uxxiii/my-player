import React from 'react';
import {
  Heart,
  ListMusic,
  Maximize2,
  Mic2,
  Music,
  PanelRight,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { formatDuration } from '../lib/format';

export const Player: React.FC = () => {
  const {
    playerState,
    togglePlayPause,
    nextTrack,
    previousTrack,
    setVolume,
    toggleMute,
    setCurrentTime,
    toggleShuffle,
    cycleRepeatMode,
    likedTracks,
    toggleLikeTrack,
    isRightPanelOpen,
    rightPanelTab,
    toggleRightPanel,
    setExpandedPlayerOpen,
  } = useMusic();

  const currentTrack = playerState.currentTrack;
  const duration = playerState.duration || currentTrack?.duration || 0;
  const progressPercent = duration > 0 ? Math.min((playerState.currentTime / duration) * 100, 100) : 0;
  const effectiveVolume = playerState.isMuted ? 0 : playerState.volume;

  const handleProgressClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setCurrentTime(ratio * duration);
  };

  const isFavorite = currentTrack ? likedTracks.some((item) => item.id === currentTrack.id) : false;

  return (
    <footer className="fixed bottom-0 left-0 right-0 z-50 flex h-[84px] items-center justify-between gap-4 bg-black px-4">
      {/* Left: Track Info */}
      <div className="flex min-w-0 flex-1 items-center gap-3.5 md:max-w-[30%]">
        {currentTrack ? (
          <>
            <button
              type="button"
              onClick={() => setExpandedPlayerOpen(true)}
              className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-md bg-[#282828]"
              title="Expand"
            >
              {currentTrack.imageUrl ? (
                <img
                  src={currentTrack.imageUrl}
                  alt={currentTrack.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-[#A7A7A7]">
                  <Music size={20} />
                </div>
              )}
            </button>

            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setExpandedPlayerOpen(true)}
                className="block max-w-full truncate text-left text-sm font-medium text-white hover:underline"
              >
                {currentTrack.title}
              </button>
              <p className="truncate text-xs text-[#B3B3B3]">{currentTrack.artist}</p>
            </div>

            <button
              type="button"
              onClick={() => toggleLikeTrack(currentTrack)}
              className={`shrink-0 p-1.5 transition-colors ${
                isFavorite ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
              }`}
              title={isFavorite ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            >
              <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          </>
        ) : (
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-md bg-[#181818] text-[#727272]">
              <Music size={18} />
            </div>
            <div>
              <p className="text-sm font-medium text-[#B3B3B3]">No track playing</p>
              <p className="text-xs text-[#727272]">Pick a song to start</p>
            </div>
          </div>
        )}
      </div>

      {/* Center: Transport + Scrub */}
      <div className="flex flex-1 flex-col items-center justify-center gap-1.5 max-w-[620px]">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={toggleShuffle}
            disabled={!currentTrack}
            className={`relative p-1 transition-colors disabled:opacity-30 ${
              playerState.isShuffled ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
            title="Shuffle"
          >
            <Shuffle size={16} />
            {playerState.isShuffled && (
              <span className="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[#1ED760]" />
            )}
          </button>

          <button
            type="button"
            onClick={previousTrack}
            disabled={!currentTrack}
            className="p-1 text-[#B3B3B3] transition-colors hover:text-white disabled:opacity-30"
            title="Previous"
          >
            <SkipBack size={18} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={togglePlayPause}
            disabled={!currentTrack}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 active:scale-95 disabled:opacity-40"
            title={playerState.isPlaying ? 'Pause' : 'Play'}
          >
            {playerState.isPlaying ? (
              <Pause size={16} fill="currentColor" />
            ) : (
              <Play size={16} fill="currentColor" className="ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            disabled={!currentTrack}
            className="p-1 text-[#B3B3B3] transition-colors hover:text-white disabled:opacity-30"
            title="Next"
          >
            <SkipForward size={18} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={cycleRepeatMode}
            disabled={!currentTrack}
            className={`relative p-1 transition-colors disabled:opacity-30 ${
              playerState.repeatMode !== 'off' ? 'text-[#1ED760]' : 'text-[#B3B3B3] hover:text-white'
            }`}
            title={`Repeat: ${playerState.repeatMode}`}
          >
            {playerState.repeatMode === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
            {playerState.repeatMode !== 'off' && (
              <span className="absolute -bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-[#1ED760]" />
            )}
          </button>
        </div>

        <div className="hidden w-full items-center gap-2 text-[11px] tabular-nums text-[#A7A7A7] sm:flex">
          <span className="w-9 text-right">{formatDuration(playerState.currentTime)}</span>
          <div
            onClick={handleProgressClick}
            className="group relative flex h-3 flex-1 cursor-pointer items-center"
          >
            <div className="h-1 w-full overflow-hidden rounded-full bg-[#4D4D4D]">
              <div
                className="h-full rounded-full bg-white transition-colors group-hover:bg-[#1ED760]"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span
              className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 rounded-full bg-white opacity-0 shadow transition-opacity group-hover:opacity-100"
              style={{ left: `${progressPercent}%` }}
            />
          </div>
          <span className="w-9">{formatDuration(duration)}</span>
        </div>
      </div>

      {/* Right: Lyrics, Queue, Panel, Volume, Fullscreen */}
      <div className="hidden flex-1 items-center justify-end gap-2 md:flex md:max-w-[30%]">
        <button
          type="button"
          onClick={() => toggleRightPanel('lyrics')}
          disabled={!currentTrack}
          className={`p-1.5 transition-colors disabled:opacity-30 ${
            isRightPanelOpen && rightPanelTab === 'lyrics'
              ? 'text-[#1ED760]'
              : 'text-[#B3B3B3] hover:text-white'
          }`}
          title="Lyrics"
        >
          <Mic2 size={16} />
        </button>

        <button
          type="button"
          onClick={() => toggleRightPanel('queue')}
          className={`p-1.5 transition-colors ${
            isRightPanelOpen && rightPanelTab === 'queue'
              ? 'text-[#1ED760]'
              : 'text-[#B3B3B3] hover:text-white'
          }`}
          title="Queue"
        >
          <ListMusic size={16} />
        </button>

        <button
          type="button"
          onClick={() => toggleRightPanel('now')}
          className={`hidden p-1.5 transition-colors lg:inline-flex ${
            isRightPanelOpen && rightPanelTab === 'now'
              ? 'text-[#1ED760]'
              : 'text-[#B3B3B3] hover:text-white'
          }`}
          title="Now Playing View"
        >
          <PanelRight size={16} />
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="p-1 text-[#B3B3B3] transition-colors hover:text-white"
            title={playerState.isMuted ? 'Unmute' : 'Mute'}
          >
            {playerState.isMuted || effectiveVolume === 0 ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
          <input
            type="range"
            min="0"
            max="100"
            value={effectiveVolume}
            onChange={(event) => setVolume(Number(event.target.value))}
            aria-label="Volume"
            className="uxx-range h-1 w-24 cursor-pointer rounded-full"
            style={{
              background: `linear-gradient(to right, #ffffff ${effectiveVolume}%, #4d4d4d ${effectiveVolume}%)`,
            }}
          />
        </div>

        {currentTrack && (
          <button
            type="button"
            onClick={() => setExpandedPlayerOpen(true)}
            className="p-1.5 text-[#B3B3B3] transition-colors hover:text-white"
            title="Full screen"
          >
            <Maximize2 size={15} />
          </button>
        )}
      </div>
    </footer>
  );
};
