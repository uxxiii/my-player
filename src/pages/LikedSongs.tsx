import React from 'react';
import { Clock3, Heart, ListPlus, Pause, Play, Plus, Shuffle } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import type { Track } from '../types';
import { buildContextualQueue } from '../lib/discovery';
import { formatDuration, formatTotalDuration } from '../lib/format';
import { Equalizer } from '../components/Equalizer';

export const LikedSongs: React.FC = () => {
  const {
    likedTracks,
    playerState,
    playTrack,
    togglePlayPause,
    setQueue,
    addToQueue,
    toggleLikeTrack,
    playlists,
    addTrackToPlaylist,
    recentScrobbles,
  } = useMusic();

  const startFromLiked = (track: Track, shuffleStart = false) => {
    void (async () => {
      const list = shuffleStart
        ? [...likedTracks].sort(() => Math.random() - 0.5)
        : likedTracks;
      const first = shuffleStart ? list[0] : track;
      const queue = await buildContextualQueue({
        focusedTrack: first,
        contextTracks: list,
        recentScrobbles,
        likedTracks,
      }).catch(() => list);
      setQueue(queue, 0, 'Liked Songs');
      playTrack(first);
    })();
  };

  return (
    <div className="main-content pb-12">
      {/* Classic Spotify Liked Songs Gradient Header */}
      <div className="bg-gradient-to-b from-[#5038A0] via-[#2B1F54] to-[#121212] px-6 pb-6 pt-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          <div className="flex h-44 w-44 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#450AF5] via-[#6D47F5] to-[#C4EFD9] text-white shadow-2xl md:h-52 md:w-52">
            <Heart size={68} fill="currentColor" />
          </div>
          <div>
            <p className="text-xs font-bold text-white">Playlist</p>
            <h1 className="font-display mt-1 text-4xl font-extrabold tracking-tight text-white md:text-6xl">
              Liked Songs
            </h1>
            <p className="mt-2 text-xs font-medium text-[#D4D4D4]">
              {likedTracks.length} {likedTracks.length === 1 ? 'song' : 'songs'},{' '}
              {formatTotalDuration(likedTracks)}
            </p>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-4">
          <button
            type="button"
            disabled={likedTracks.length === 0}
            onClick={() => startFromLiked(likedTracks[0])}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1ED760] text-black shadow-play-btn transition-transform hover:scale-105 hover:bg-[#3BE477] disabled:opacity-40"
            title="Play"
          >
            <Play size={22} fill="currentColor" className="ml-0.5" />
          </button>
          <button
            type="button"
            disabled={likedTracks.length < 2}
            onClick={() => startFromLiked(likedTracks[0], true)}
            className="flex h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-bold text-white transition-colors hover:bg-white/20 disabled:opacity-40"
          >
            <Shuffle size={15} />
            <span>Shuffle</span>
          </button>
        </div>
      </div>

      {/* Tracklist */}
      <div className="px-5 py-4 md:px-6">
        {likedTracks.length > 0 ? (
          <>
            <div className="mb-2 grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 border-b border-white/10 px-3 pb-2 text-xs font-medium text-[#A7A7A7] md:grid-cols-[2rem_minmax(0,1.4fr)_minmax(0,0.8fr)_5.5rem]">
              <span className="text-center">#</span>
              <span>Title</span>
              <span className="hidden md:block">Album</span>
              <span className="flex justify-end">
                <Clock3 size={14} />
              </span>
            </div>

            <div className="space-y-0.5">
              {likedTracks.map((track: Track, index: number) => {
                const isCurrent = playerState.currentTrack?.id === track.id;

                return (
                  <div
                    key={track.id}
                    className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 rounded-md px-3 py-2 transition-colors hover:bg-white/[0.08] md:grid-cols-[2rem_minmax(0,1.4fr)_minmax(0,0.8fr)_5.5rem]"
                  >
                    <div className="flex items-center justify-center">
                      <span className="text-xs tabular-nums text-[#A7A7A7] group-hover:hidden">
                        {isCurrent && playerState.isPlaying ? <Equalizer /> : index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => (isCurrent ? togglePlayPause() : startFromLiked(track))}
                        className="hidden text-white group-hover:inline-flex"
                      >
                        {isCurrent && playerState.isPlaying ? (
                          <Pause size={15} fill="currentColor" />
                        ) : (
                          <Play size={15} fill="currentColor" />
                        )}
                      </button>
                    </div>

                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={track.imageUrl}
                        alt={track.title}
                        className="h-10 w-10 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0">
                        <p className={`truncate text-sm font-medium ${isCurrent ? 'text-[#1ED760]' : 'text-white'}`}>
                          {track.title}
                        </p>
                        <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                      </div>
                    </div>

                    <p className="hidden truncate text-xs text-[#A7A7A7] md:block">{track.album}</p>

                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => addToQueue(track)}
                        className="hidden p-1.5 text-[#A7A7A7] hover:text-white group-hover:inline-flex"
                        title="Add to queue"
                      >
                        <ListPlus size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleLikeTrack(track)}
                        className="p-1.5 text-[#1ED760]"
                        title="Remove from Liked Songs"
                      >
                        <Heart size={15} fill="currentColor" />
                      </button>
                      {playlists.length > 0 && (
                        <div className="relative hidden group/menu group-hover:inline-flex">
                          <button
                            type="button"
                            className="p-1.5 text-[#A7A7A7] hover:text-white"
                            title="Add to playlist"
                          >
                            <Plus size={15} />
                          </button>
                          <div className="pointer-events-none absolute right-0 top-8 z-20 w-44 rounded-lg bg-[#282828] p-1 opacity-0 shadow-xl transition-opacity group-hover/menu:pointer-events-auto group-hover/menu:opacity-100">
                            {playlists.map((playlist) => (
                              <button
                                key={playlist.id}
                                type="button"
                                onClick={() => void addTrackToPlaylist(playlist.id, track)}
                                className="w-full truncate rounded px-3 py-2 text-left text-xs text-white hover:bg-white/10"
                              >
                                {playlist.name}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                      <span className="text-xs tabular-nums text-[#A7A7A7] group-hover:hidden">
                        {formatDuration(track.duration)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="py-16 text-center">
            <Heart size={36} className="mx-auto mb-3 text-[#A7A7A7]" />
            <p className="text-lg font-bold text-white">Songs you like will appear here</p>
            <p className="mt-1 text-sm text-[#A7A7A7]">
              Save songs by tapping Save or the heart icon.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
