import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Heart,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Plus,
  Search as SearchIcon,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import type { Track } from '../types';
import { api } from '../lib/api';
import { spotifyApi } from '../lib/spotify';
import { buildSmartQueue } from '../lib/discovery';
import { formatDuration } from '../lib/format';
import { Equalizer } from '../components/Equalizer';

const BROWSE_CATEGORIES = [
  { label: 'Pop', query: 'pop hits', bg: '#E8115B' },
  { label: 'Hip-Hop', query: 'hip hop rap', bg: '#DC148C' },
  { label: 'R&B', query: 'rnb soul', bg: '#8D67AB' },
  { label: 'Indie', query: 'indie alternative', bg: '#E91429' },
  { label: 'Chill', query: 'lofi chill', bg: '#0D73EC' },
  { label: 'Jazz', query: 'jazz classics', bg: '#477D95' },
  { label: 'Electronic', query: 'electronic house', bg: '#006450' },
  { label: 'Rock', query: 'rock classics', bg: '#BA5D07' },
];

export const Search: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);

  const {
    playerState,
    playTrack,
    togglePlayPause,
    setQueue,
    addToQueue,
    likedTracks,
    toggleLikeTrack,
    addTrackToPlaylist,
    playlists,
    recentScrobbles,
    isSpotifyConnected,
  } = useMusic();

  const searchQuery = new URLSearchParams(location.search).get('q') ?? '';

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    let cancelled = false;
    const run = async () => {
      setLoading(true);
      try {
        if (isSpotifyConnected) {
          const spotifyTracks = await spotifyApi.searchTracks(trimmed);
          if (!cancelled && spotifyTracks.length > 0) {
            setSearchResults(spotifyTracks);
            return;
          }
        }
        const { tracks } = await api.searchTracks(trimmed);
        if (!cancelled) setSearchResults(tracks);
      } catch (error) {
        console.error('Search failed:', error);
        if (!cancelled) setSearchResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [searchQuery, isSpotifyConnected]);

  const visibleResults = searchQuery.trim() ? searchResults : [];
  const isSearching = searchQuery.trim() ? loading : false;
  const topResult = visibleResults[0];

  const handlePlay = async (track: Track) => {
    if (playerState.currentTrack?.id === track.id) {
      togglePlayPause();
      return;
    }

    const queue = await buildSmartQueue({
      focusedTrack: track,
      recentScrobbles,
      likedTracks,
      excludedTrackIds: visibleResults.map((item) => item.id),
    }).catch(() => [track, ...visibleResults.filter((item) => item.id !== track.id)]);

    setQueue(queue, 0, `${track.title} Radio`);
    playTrack(track);
  };

  return (
    <div className="main-content px-5 pt-3 pb-10 md:px-6">
      {!searchQuery.trim() ? (
        <div>
          <h1 className="font-display mb-5 text-2xl font-bold tracking-tight text-white">
            Browse all
          </h1>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {BROWSE_CATEGORIES.map((cat) => (
              <button
                key={cat.label}
                type="button"
                onClick={() => navigate(`/search?q=${encodeURIComponent(cat.query)}`)}
                style={{ backgroundColor: cat.bg }}
                className="relative h-40 overflow-hidden rounded-xl p-4 text-left transition-transform duration-150 hover:scale-[1.02]"
              >
                <span className="font-display text-xl font-extrabold tracking-tight text-white">
                  {cat.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <div className="mb-5 flex items-center justify-between">
            <h1 className="font-display text-2xl font-bold tracking-tight text-white">
              Search results for “{searchQuery}”
            </h1>
            {isSearching && <Loader2 size={18} className="animate-spin text-[#1ED760]" />}
          </div>

          {!isSearching && visibleResults.length === 0 ? (
            <div className="py-16 text-center">
              <SearchIcon size={36} className="mx-auto mb-3 text-[#A7A7A7]" />
              <p className="text-lg font-bold text-white">No results found for “{searchQuery}”</p>
              <p className="mt-1 text-sm text-[#A7A7A7]">
                Check your spelling or try searching for a different artist or song.
              </p>
            </div>
          ) : (
            <>
              {topResult && (
                <div className="mb-8 grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
                  <div>
                    <h2 className="font-display mb-3 text-lg font-bold text-white">Top result</h2>
                    <div
                      onClick={() => void handlePlay(topResult)}
                      className="group relative cursor-pointer rounded-xl bg-[#181818] p-5 transition-colors hover:bg-[#282828]"
                    >
                      <img
                        src={topResult.imageUrl}
                        alt={topResult.title}
                        className="h-24 w-24 rounded-lg object-cover shadow-lg"
                      />
                      <h3 className="font-display mt-4 line-clamp-1 text-2xl font-extrabold tracking-tight text-white">
                        {topResult.title}
                      </h3>
                      <p className="mt-1 truncate text-sm text-[#A7A7A7]">
                        Song · <span className="font-medium text-white">{topResult.artist}</span>
                      </p>

                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void handlePlay(topResult);
                        }}
                        className="absolute bottom-5 right-5 flex h-12 w-12 translate-y-2 items-center justify-center rounded-full bg-[#1ED760] text-black opacity-0 shadow-play-btn transition-all group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105"
                      >
                        {playerState.currentTrack?.id === topResult.id && playerState.isPlaying ? (
                          <Pause size={20} fill="currentColor" />
                        ) : (
                          <Play size={20} fill="currentColor" className="ml-0.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <h2 className="font-display mb-3 text-lg font-bold text-white">Songs</h2>
                    <div className="space-y-1">
                      {visibleResults.slice(0, 4).map((track) => {
                        const isCurrent = playerState.currentTrack?.id === track.id;
                        const isLiked = likedTracks.some((item) => item.id === track.id);
                        return (
                          <div
                            key={`top-${track.id}`}
                            className="group flex items-center gap-3 rounded-md px-2.5 py-2 transition-colors hover:bg-white/[0.08]"
                          >
                            <button
                              type="button"
                              onClick={() => void handlePlay(track)}
                              className="relative h-10 w-10 shrink-0 overflow-hidden rounded"
                            >
                              <img src={track.imageUrl} alt={track.title} className="h-full w-full object-cover" />
                              <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
                                {isCurrent && playerState.isPlaying ? (
                                  <Pause size={15} fill="currentColor" className="text-white" />
                                ) : (
                                  <Play size={15} fill="currentColor" className="text-white" />
                                )}
                              </span>
                            </button>

                            <div className="min-w-0 flex-1">
                              <p className={`truncate text-sm font-medium ${isCurrent ? 'text-[#1ED760]' : 'text-white'}`}>
                                {track.title}
                              </p>
                              <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                            </div>

                            {isCurrent && playerState.isPlaying && <Equalizer />}

                            <button
                              type="button"
                              onClick={() => addToQueue(track)}
                              className="p-1.5 text-[#A7A7A7] opacity-0 hover:text-white group-hover:opacity-100"
                              title="Add to queue"
                            >
                              <ListPlus size={15} />
                            </button>

                            <button
                              type="button"
                              onClick={() => toggleLikeTrack(track)}
                              className={`p-1.5 ${
                                isLiked ? 'text-[#1ED760]' : 'text-[#A7A7A7] opacity-0 hover:text-white group-hover:opacity-100'
                              }`}
                            >
                              <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                            </button>

                            <span className="w-10 text-right text-xs tabular-nums text-[#A7A7A7]">
                              {formatDuration(track.duration)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {visibleResults.length > 4 && (
                <div>
                  <h2 className="font-display mb-3 text-lg font-bold text-white">
                    More tracks
                  </h2>
                  <div className="space-y-0.5">
                    {visibleResults.slice(4).map((track) => {
                      const isCurrent = playerState.currentTrack?.id === track.id;
                      const isLiked = likedTracks.some((item) => item.id === track.id);

                      return (
                        <div
                          key={track.id}
                          className="group flex items-center gap-3 rounded-md px-2.5 py-2 transition-colors hover:bg-white/[0.08]"
                        >
                          <button
                            type="button"
                            onClick={() => void handlePlay(track)}
                            className="relative h-10 w-10 shrink-0 overflow-hidden rounded"
                          >
                            <img src={track.imageUrl} alt={track.title} className="h-full w-full object-cover" />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
                              <Play size={15} fill="currentColor" className="text-white" />
                            </span>
                          </button>

                          <div className="min-w-0 flex-1">
                            <p className={`truncate text-sm font-medium ${isCurrent ? 'text-[#1ED760]' : 'text-white'}`}>
                              {track.title}
                            </p>
                            <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                          </div>

                          <div className="hidden max-w-[200px] truncate text-xs text-[#A7A7A7] md:block">
                            {track.album}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => addToQueue(track)}
                              className="p-1.5 text-[#A7A7A7] opacity-0 hover:text-white group-hover:opacity-100"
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
                                  : 'text-[#A7A7A7] opacity-0 hover:text-white group-hover:opacity-100'
                              }`}
                            >
                              <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                            </button>

                            {playlists.length > 0 && (
                              <div className="relative group/menu">
                                <button
                                  type="button"
                                  className="p-1.5 text-[#A7A7A7] opacity-0 hover:text-white group-hover:opacity-100"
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

                            <span className="w-10 text-right text-xs tabular-nums text-[#A7A7A7]">
                              {formatDuration(track.duration)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
