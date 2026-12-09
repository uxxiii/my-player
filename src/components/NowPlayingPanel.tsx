import React, { useState } from 'react';
import {
  GripVertical,
  Heart,
  Link2,
  Music,
  Play,
  Radio,
  Trash2,
  X,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { formatDuration } from '../lib/format';
import { Equalizer } from './Equalizer';
import { SyncedLyricsView } from './SyncedLyricsView';

export const NowPlayingPanel: React.FC = () => {
  const {
    playerState,
    recentScrobbles,
    saveManualYouTubeSource,
    playTrack,
    playFromQueue,
    playFromUserQueue,
    removeFromQueue,
    removeFromUserQueue,
    reorderUserQueue,
    clearUserQueue,
    startTrackRadio,
    likedTracks,
    toggleLikeTrack,
    rightPanelTab,
    setRightPanelTab,
    setRightPanelOpen,
  } = useMusic();

  const [showFixSource, setShowFixSource] = useState(false);
  const [manualYoutubeUrl, setManualYoutubeUrl] = useState('');
  const [manualSourceSaving, setManualSourceSaving] = useState(false);
  const [manualSourceMessage, setManualSourceMessage] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const track = playerState.currentTrack;
  const userQueue = playerState.userQueue;
  const contextTracks = playerState.queue.slice(playerState.currentIndex + 1);
  const nextUpTrack = userQueue[0] ?? contextTracks[0];
  const isFavorite = track ? likedTracks.some((item) => item.id === track.id) : false;

  const handleSaveManualSource = async () => {
    if (!track || !manualYoutubeUrl.trim()) return;

    setManualSourceSaving(true);
    setManualSourceMessage('');
    try {
      const updatedTrack = await saveManualYouTubeSource(track, manualYoutubeUrl.trim());
      setManualYoutubeUrl('');
      setManualSourceMessage('Saved! Replaying from your link.');
      playTrack(updatedTrack);
    } catch {
      setManualSourceMessage('Paste a valid YouTube URL or video ID.');
    } finally {
      setManualSourceSaving(false);
    }
  };

  return (
    <aside className="flex h-full w-full flex-col bg-[#121212]">
      {/* Header Tabs */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'now', label: 'Now playing' },
              { id: 'queue', label: userQueue.length > 0 ? `Queue (${userQueue.length})` : 'Queue' },
              { id: 'lyrics', label: 'Lyrics' },
            ] as const
          ).map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setRightPanelTab(id)}
              className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                rightPanelTab === id
                  ? 'bg-white text-black'
                  : 'text-[#A7A7A7] hover:bg-[#232323] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setRightPanelOpen(false)}
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#A7A7A7] hover:bg-[#232323] hover:text-white"
          title="Close"
        >
          <X size={16} />
        </button>
      </div>

      {/* Body */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 no-scrollbar">
        {/* NOW PLAYING */}
        {rightPanelTab === 'now' && (
          <>
            {track ? (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-xl bg-[#181818]">
                  {track.imageUrl ? (
                    <img
                      src={track.imageUrl}
                      alt={track.title}
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square w-full items-center justify-center bg-[#282828] text-[#A7A7A7]">
                      <Music size={48} />
                    </div>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-display truncate text-xl font-bold text-white">
                      {track.title}
                    </h3>
                    <p className="truncate text-sm text-[#A7A7A7]">{track.artist}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleLikeTrack(track)}
                    className={`mt-0.5 shrink-0 p-1.5 ${
                      isFavorite ? 'text-[#1ED760]' : 'text-[#A7A7A7] hover:text-white'
                    }`}
                  >
                    <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {track.sourceLabel && (
                    <span className="rounded-full bg-[#232323] px-2.5 py-1 text-[11px] font-medium text-[#B3B3B3]">
                      {track.sourceLabel}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void startTrackRadio(track)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#232323] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#2E2E2E]"
                  >
                    <Radio size={11} className="text-[#1ED760]" />
                    <span>Song radio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowFixSource((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#232323] px-2.5 py-1 text-[11px] font-medium text-[#B3B3B3] hover:text-white"
                  >
                    <Link2 size={11} />
                    <span>Fix audio</span>
                  </button>
                </div>

                {showFixSource && (
                  <div className="space-y-2 rounded-xl bg-[#181818] p-3">
                    <input
                      type="text"
                      value={manualYoutubeUrl}
                      onChange={(event) => setManualYoutubeUrl(event.target.value)}
                      placeholder="Paste YouTube URL or video ID"
                      className="w-full rounded-md bg-[#242424] px-3 py-2 text-xs text-white outline-none focus:ring-1 focus:ring-white/30"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveManualSource()}
                      disabled={manualSourceSaving || !manualYoutubeUrl.trim()}
                      className="w-full rounded-full bg-[#1ED760] py-1.5 text-xs font-bold text-black disabled:opacity-40"
                    >
                      {manualSourceSaving ? 'Saving...' : 'Save link'}
                    </button>
                    {manualSourceMessage && (
                      <p className="text-[11px] text-[#1ED760]">{manualSourceMessage}</p>
                    )}
                  </div>
                )}

                {/* Next in queue card */}
                {nextUpTrack && (
                  <div className="rounded-xl bg-[#181818] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="text-xs font-bold text-white">Next in queue</span>
                      <button
                        type="button"
                        onClick={() => setRightPanelTab('queue')}
                        className="text-xs font-semibold text-[#A7A7A7] hover:text-white hover:underline"
                      >
                        Open queue
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        userQueue.length > 0
                          ? playFromUserQueue(0)
                          : playFromQueue(playerState.currentIndex + 1)
                      }
                      className="flex w-full items-center gap-3 rounded-md p-1 text-left hover:bg-white/[0.06]"
                    >
                      <img
                        src={nextUpTrack.imageUrl}
                        alt={nextUpTrack.title}
                        className="h-10 w-10 rounded object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-white">{nextUpTrack.title}</p>
                        <p className="truncate text-xs text-[#A7A7A7]">{nextUpTrack.artist}</p>
                      </div>
                    </button>
                  </div>
                )}

                {/* Recently Played */}
                {recentScrobbles.length > 0 && (
                  <div className="rounded-xl bg-[#181818] p-3.5">
                    <p className="mb-2.5 text-xs font-bold text-white">Recently played</p>
                    <div className="space-y-1">
                      {recentScrobbles.slice(0, 5).map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => playTrack(entry.track)}
                          className="flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-white/[0.06]"
                        >
                          <img
                            src={entry.track.imageUrl}
                            alt={entry.track.title}
                            className="h-9 w-9 rounded object-cover"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-medium text-white">{entry.track.title}</p>
                            <p className="truncate text-[11px] text-[#A7A7A7]">{entry.track.artist}</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-64 flex-col items-center justify-center text-center text-sm text-[#A7A7A7]">
                Play a track to see artwork, queue, and lyrics.
              </div>
            )}
          </>
        )}

        {/* SPOTIFY TWO-TIER QUEUE */}
        {rightPanelTab === 'queue' && (
          <div className="space-y-5">
            {track && (
              <div>
                <p className="mb-2 text-xs font-bold text-[#A7A7A7]">Now playing</p>
                <div className="flex items-center gap-3 rounded-md bg-[#181818] p-2">
                  <img src={track.imageUrl} alt={track.title} className="h-10 w-10 rounded object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#1ED760]">{track.title}</p>
                    <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                  </div>
                  {playerState.isPlaying && <Equalizer />}
                </div>
              </div>
            )}

            {/* Tier 1: Manual User Queue (Drag-and-drop reorderable!) */}
            {userQueue.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold text-white">Next in queue</p>
                  <button
                    type="button"
                    onClick={clearUserQueue}
                    className="rounded-full border border-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:border-white"
                  >
                    Clear queue
                  </button>
                </div>

                <div className="space-y-1">
                  {userQueue.map((item, idx) => (
                    <div
                      key={`uq-${item.id}-${idx}`}
                      draggable
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOverIndex(idx);
                      }}
                      onDragLeave={() => setDragOverIndex(null)}
                      onDrop={() => {
                        if (dragIndex !== null && dragIndex !== idx) {
                          reorderUserQueue(dragIndex, idx);
                        }
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setDragOverIndex(null);
                      }}
                      className={`group flex items-center gap-2 rounded-md p-1.5 transition-colors hover:bg-white/[0.08] ${
                        dragOverIndex === idx ? 'border-t-2 border-[#1ED760]' : ''
                      }`}
                    >
                      <span className="cursor-grab text-[#727272] hover:text-white active:cursor-grabbing">
                        <GripVertical size={14} />
                      </span>
                      <button
                        type="button"
                        onClick={() => playFromUserQueue(idx)}
                        className="relative h-9 w-9 shrink-0 overflow-hidden rounded"
                      >
                        <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 group-hover:opacity-100">
                          <Play size={13} fill="currentColor" className="text-white" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => playFromUserQueue(idx)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-sm font-medium text-white">{item.title}</p>
                        <p className="truncate text-xs text-[#A7A7A7]">{item.artist}</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromUserQueue(idx)}
                        className="p-1 text-[#A7A7A7] opacity-0 hover:text-red-400 group-hover:opacity-100"
                        title="Remove"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Tier 2: Context / Radio Queue */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="truncate text-xs font-bold text-[#A7A7A7]">
                  Next from: <span className="text-white">{playerState.queueSource}</span>
                </p>
              </div>

              {contextTracks.length > 0 ? (
                <div className="space-y-1">
                  {contextTracks.slice(0, 20).map((item, offset) => {
                    const actualIndex = playerState.currentIndex + 1 + offset;
                    return (
                      <div
                        key={`cq-${item.id}-${actualIndex}`}
                        className="group flex items-center gap-2.5 rounded-md p-1.5 hover:bg-white/[0.08]"
                      >
                        <button
                          type="button"
                          onClick={() => playFromQueue(actualIndex)}
                          className="relative h-9 w-9 shrink-0 overflow-hidden rounded"
                        >
                          <img src={item.imageUrl} alt={item.title} className="h-full w-full object-cover" />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 group-hover:opacity-100">
                            <Play size={13} fill="currentColor" className="text-white" />
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => playFromQueue(actualIndex)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-sm font-medium text-white">{item.title}</p>
                          <p className="truncate text-xs text-[#A7A7A7]">{item.artist}</p>
                        </button>
                        <span className="text-[11px] tabular-nums text-[#A7A7A7] group-hover:hidden">
                          {formatDuration(item.duration)}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeFromQueue(actualIndex)}
                          className="hidden p-1 text-[#A7A7A7] hover:text-red-400 group-hover:inline-flex"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-[#A7A7A7]">
                  {userQueue.length > 0
                    ? 'Autoplay will pick similar songs after your queue.'
                    : 'Add songs to your queue or start a track to build Up Next.'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* LYRICS */}
        {rightPanelTab === 'lyrics' && <SyncedLyricsView variant="panel" />}
      </div>
    </aside>
  );
};
