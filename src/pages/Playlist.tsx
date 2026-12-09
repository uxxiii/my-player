import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Clock3,
  Ellipsis,
  Heart,
  ListPlus,
  Pause,
  Play,
  Plus,
  Search,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { api } from '../lib/api';
import { buildContextualQueue, loadPlaylistRecommendations } from '../lib/discovery';
import { formatDuration, formatTotalDuration } from '../lib/format';
import type { Track } from '../types';
import { Equalizer } from '../components/Equalizer';
import { PlaylistCover } from '../components/PlaylistCover';

export const Playlist: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    playlists,
    playerState,
    playTrack,
    togglePlayPause,
    setQueue,
    addToQueue,
    removeTrackFromPlaylist,
    likedTracks,
    recentScrobbles,
    toggleLikeTrack,
    updatePlaylist,
    addTrackToPlaylist,
    deletePlaylist,
  } = useMusic();

  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [recommendedTracks, setRecommendedTracks] = useState<Track[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);

  const playlist = playlists.find((item) => item.id === id);

  useEffect(() => {
    let cancelled = false;
    const loadRecs = async () => {
      if (!playlist) return;
      try {
        const tracks = await loadPlaylistRecommendations({
          playlistTracks: playlist.tracks,
          fallbackArtist: playlist.tracks[0]?.artist,
        });
        if (!cancelled) setRecommendedTracks(tracks.slice(0, 6));
      } catch (error) {
        console.error('Failed to load playlist recommendations:', error);
        if (!cancelled) setRecommendedTracks([]);
      }
    };

    void loadRecs();
    return () => {
      cancelled = true;
    };
  }, [playlist]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchLoading(true);
      try {
        const response = await api.searchTracks(trimmed);
        if (!cancelled) setSearchResults(response.tracks);
      } catch (error) {
        console.error('Playlist search failed:', error);
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setSearchLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const visibleSearchResults = searchQuery.trim() ? searchResults : [];
  const isSearchingTracks = searchQuery.trim() ? searchLoading : false;

  if (!playlist) {
    return (
      <div className="main-content flex items-center justify-center p-10">
        <p className="text-lg font-bold text-[#A7A7A7]">Playlist not found</p>
      </div>
    );
  }

  const startPlaylistFrom = (track: Track, shuffleStart = false) => {
    void (async () => {
      const tracksToQueue = shuffleStart
        ? [...playlist.tracks].sort(() => Math.random() - 0.5)
        : playlist.tracks;
      const first = shuffleStart ? tracksToQueue[0] : track;
      const queue = await buildContextualQueue({
        focusedTrack: first,
        contextTracks: tracksToQueue,
        recentScrobbles,
        likedTracks,
      }).catch(() => tracksToQueue);

      setQueue(queue, 0, playlist.name);
      playTrack(first);
    })();
  };

  const handleDeletePlaylist = async () => {
    await deletePlaylist(playlist.id);
    navigate('/');
  };

  return (
    <div className="main-content pb-12">
      {/* Spotify Playlist Hero */}
      <div className="bg-gradient-to-b from-[#2A2A2A] to-[#121212] px-6 pb-6 pt-6">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end">
          <PlaylistCover
            playlist={playlist}
            className="h-44 w-44 rounded-lg shadow-2xl md:h-52 md:w-52"
            iconSize={56}
          />

          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-white">Playlist</p>
            {editingName ? (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                  className="rounded-md bg-[#242424] px-3.5 py-2 text-lg font-bold text-white outline-none ring-1 ring-white/30"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (newName.trim()) {
                      await updatePlaylist(playlist.id, { name: newName.trim() });
                    }
                    setEditingName(false);
                  }}
                  className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold text-white"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <h1
                onClick={() => {
                  setEditingName(true);
                  setNewName(playlist.name);
                }}
                title="Click to rename"
                className="font-display mt-1 cursor-pointer truncate text-4xl font-extrabold tracking-tight text-white md:text-6xl"
              >
                {playlist.name}
              </h1>
            )}
            {playlist.description && (
              <p className="mt-2 max-w-2xl text-sm text-[#B3B3B3]">{playlist.description}</p>
            )}
            <p className="mt-2 text-xs font-medium text-[#B3B3B3]">
              {playlist.tracks.length} {playlist.tracks.length === 1 ? 'song' : 'songs'},{' '}
              {formatTotalDuration(playlist.tracks)}
            </p>
          </div>
        </div>

        {/* Action Row */}
        <div className="mt-6 flex items-center gap-4">
          <button
            type="button"
            disabled={playlist.tracks.length === 0}
            onClick={() => startPlaylistFrom(playlist.tracks[0])}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-[#1ED760] text-black shadow-play-btn transition-transform hover:scale-105 hover:bg-[#3BE477] disabled:opacity-40"
            title="Play"
          >
            <Play size={22} fill="currentColor" className="ml-0.5" />
          </button>

          <button
            type="button"
            disabled={playlist.tracks.length < 2}
            onClick={() => startPlaylistFrom(playlist.tracks[0], true)}
            className="flex h-10 items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-bold text-white transition-colors hover:bg-white/20 disabled:opacity-40"
          >
            <Shuffle size={15} />
            <span>Shuffle</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#B3B3B3] hover:text-white"
            >
              <Ellipsis size={22} />
            </button>
            {menuOpen && (
              <div className="absolute left-0 top-11 z-20 w-44 rounded-lg bg-[#282828] p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => void handleDeletePlaylist()}
                  className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-xs font-medium text-red-400 hover:bg-white/10"
                >
                  <Trash2 size={14} />
                  <span>Delete playlist</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tracklist */}
      <div className="px-5 py-4 md:px-6">
        {playlist.tracks.length > 0 ? (
          <div className="mb-10">
            <div className="mb-2 grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 border-b border-white/10 px-3 pb-2 text-xs font-medium text-[#A7A7A7] md:grid-cols-[2rem_minmax(0,1.4fr)_minmax(0,0.8fr)_5rem]">
              <span className="text-center">#</span>
              <span>Title</span>
              <span className="hidden md:block">Album</span>
              <span className="flex justify-end">
                <Clock3 size={14} />
              </span>
            </div>

            <div className="space-y-0.5">
              {playlist.tracks.map((track, index) => {
                const isCurrent = playerState.currentTrack?.id === track.id;
                const isLiked = likedTracks.some((item) => item.id === track.id);

                return (
                  <div
                    key={track.id}
                    className="group grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 rounded-md px-3 py-2 transition-colors hover:bg-white/[0.08] md:grid-cols-[2rem_minmax(0,1.4fr)_minmax(0,0.8fr)_5rem]"
                  >
                    <div className="flex items-center justify-center">
                      <span className="text-xs tabular-nums text-[#A7A7A7] group-hover:hidden">
                        {isCurrent && playerState.isPlaying ? <Equalizer /> : index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => (isCurrent ? togglePlayPause() : startPlaylistFrom(track))}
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
                        className={`p-1.5 ${
                          isLiked
                            ? 'text-[#1ED760]'
                            : 'hidden text-[#A7A7A7] hover:text-white group-hover:inline-flex'
                        }`}
                      >
                        <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeTrackFromPlaylist(playlist.id, track.id)}
                        className="hidden p-1.5 text-[#A7A7A7] hover:text-red-400 group-hover:inline-flex"
                        title="Remove"
                      >
                        <Trash2 size={14} />
                      </button>
                      <span className="text-xs tabular-nums text-[#A7A7A7] group-hover:hidden">
                        {formatDuration(track.duration)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mb-8 border-b border-white/10 pb-8">
            <p className="text-base font-bold text-white">Let’s find something for your playlist</p>
          </div>
        )}

        {/* Inline Add Songs */}
        <section className="mb-10 max-w-xl">
          <div className="relative">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A7A7A7]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search for songs or artists"
              className="w-full rounded-md bg-[#242424] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#A7A7A7] outline-none focus:ring-1 focus:ring-white/30"
            />
          </div>

          {isSearchingTracks && <p className="mt-2 text-xs text-[#A7A7A7]">Searching...</p>}

          {visibleSearchResults.length > 0 && (
            <div className="mt-3 space-y-1">
              {visibleSearchResults.slice(0, 6).map((track) => {
                const alreadyInPlaylist = playlist.tracks.some((item) => item.id === track.id);
                return (
                  <div
                    key={track.id}
                    className="flex items-center gap-3 rounded-md px-2.5 py-2 hover:bg-white/[0.08]"
                  >
                    <img src={track.imageUrl} alt={track.title} className="h-10 w-10 rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{track.title}</p>
                      <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyInPlaylist}
                      onClick={() => void addTrackToPlaylist(playlist.id, track)}
                      className={`inline-flex items-center gap-1 rounded-full border px-4 py-1 text-xs font-bold transition-colors ${
                        alreadyInPlaylist
                          ? 'border-white/10 text-[#A7A7A7]'
                          : 'border-white/30 text-white hover:border-white'
                      }`}
                    >
                      <Plus size={13} />
                      <span>{alreadyInPlaylist ? 'Added' : 'Add'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recommended */}
        {recommendedTracks.length > 0 && (
          <section>
            <h2 className="font-display mb-1 text-lg font-bold text-white">Recommended</h2>
            <p className="mb-3 text-xs text-[#A7A7A7]">Based on what’s in this playlist</p>
            <div className="space-y-0.5">
              {recommendedTracks.map((track) => (
                <div
                  key={`rec-${track.id}`}
                  className="flex items-center gap-3 rounded-md px-2.5 py-2 hover:bg-white/[0.08]"
                >
                  <img src={track.imageUrl} alt={track.title} className="h-10 w-10 rounded object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{track.title}</p>
                    <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void addTrackToPlaylist(playlist.id, track)}
                    className="rounded-full border border-white/30 px-4 py-1 text-xs font-bold text-white hover:border-white"
                  >
                    Add
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
