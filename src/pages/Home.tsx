import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ListPlus, Pause, Play } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import type { Track } from '../types';
import { api } from '../lib/api';
import { spotifyApi } from '../lib/spotify';
import { buildSmartQueue, loadPersonalizedRecommendations } from '../lib/discovery';
import { getGreetingByTime } from '../lib/format';
import { Equalizer } from '../components/Equalizer';
import { PlaylistCover } from '../components/PlaylistCover';

type HomeFilter = 'all' | 'pins' | 'playlists' | 'trending';

export const Home: React.FC = () => {
  const [activeFilter, setActiveFilter] = useState<HomeFilter>('all');
  const [trendingTracks, setTrendingTracks] = useState<Track[]>([]);
  const [recommendedTracks, setRecommendedTracks] = useState<Track[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(true);

  const {
    user,
    playerState,
    playTrack,
    togglePlayPause,
    setQueue,
    addToQueue,
    likedTracks,
    toggleLikeTrack,
    playlists,
    recentScrobbles,
    isSpotifyConnected,
  } = useMusic();

  useEffect(() => {
    let cancelled = false;
    const loadFeed = async () => {
      setLoadingFeed(true);
      try {
        if (isSpotifyConnected) {
          const [topTracks, savedTracks] = await Promise.all([
            spotifyApi.getTopTracks(20).catch(() => [] as Track[]),
            spotifyApi.getSavedTracks(20).catch(() => [] as Track[]),
          ]);
          if (!cancelled && (topTracks.length > 0 || savedTracks.length > 0)) {
            setRecommendedTracks(topTracks.length > 0 ? topTracks : savedTracks);
            setTrendingTracks(savedTracks.length > 0 ? savedTracks : topTracks);
            return;
          }
        }

        const [trendingRes, recs] = await Promise.all([
          api.getTrendingTracks().catch(() => ({ tracks: [] as Track[] })),
          loadPersonalizedRecommendations({
            recentScrobbles,
            likedTracks,
            fallbackArtist: 'The Weeknd',
          }).catch(() => [] as Track[]),
        ]);

        if (!cancelled) {
          setTrendingTracks(trendingRes.tracks ?? []);
          setRecommendedTracks(recs ?? []);
        }
      } finally {
        if (!cancelled) setLoadingFeed(false);
      }
    };

    void loadFeed();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isSpotifyConnected]);

  const recentlyPlayedTracks = useMemo(() => {
    const seen = new Set<string>();
    return recentScrobbles
      .map((entry) => entry.track)
      .filter((track) => {
        if (seen.has(track.id)) return false;
        seen.add(track.id);
        return true;
      });
  }, [recentScrobbles]);

  const pinTracks = useMemo(() => {
    const combined = [...recommendedTracks, ...trendingTracks];
    const seen = new Set<string>();
    return combined
      .filter((track) => {
        if (seen.has(track.id)) return false;
        seen.add(track.id);
        return true;
      })
      .slice(0, 15);
  }, [recommendedTracks, trendingTracks]);

  const handlePlayTrack = async (track: Track) => {
    if (playerState.currentTrack?.id === track.id) {
      togglePlayPause();
      return;
    }

    const queue = await buildSmartQueue({
      focusedTrack: track,
      recentScrobbles,
      likedTracks,
      excludedTrackIds: [],
    }).catch(() => [track, ...pinTracks.filter((item) => item.id !== track.id)]);

    setQueue(queue, 0, `${track.title} Radio`);
    playTrack(track);
  };

  return (
    <div className="main-content px-5 pt-2 pb-10 md:px-6">
      {/* Spotify Filter Chips */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'pins', label: 'Discover' },
            { id: 'playlists', label: 'Playlists' },
            { id: 'trending', label: 'Trending' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveFilter(tab.id)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              activeFilter === tab.id
                ? 'bg-white text-black'
                : 'bg-[#232323] text-white hover:bg-[#2E2E2E]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Greeting + Spotify Compact Quick Picks */}
      {(activeFilter === 'all' || activeFilter === 'playlists') && (
        <section className="mb-8">
          <h1 className="font-display mb-4 text-2xl font-extrabold tracking-tight text-white md:text-3xl">
            {getGreetingByTime()}
          </h1>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {/* Liked Songs */}
            <Link
              to="/liked"
              className="group flex h-14 items-center gap-3 overflow-hidden rounded-md bg-white/[0.07] pr-3 transition-colors hover:bg-white/[0.16]"
            >
              <div className="flex h-14 w-14 shrink-0 items-center justify-center bg-gradient-to-br from-[#450AF5] via-[#6D47F5] to-[#C4EFD9] text-white">
                <Heart size={20} fill="currentColor" />
              </div>
              <span className="truncate text-sm font-bold text-white">Liked Songs</span>
            </Link>

            {/* User Playlists */}
            {playlists.slice(0, 5).map((playlist) => (
              <Link
                key={playlist.id}
                to={`/playlist/${playlist.id}`}
                className="group flex h-14 items-center gap-3 overflow-hidden rounded-md bg-white/[0.07] pr-3 transition-colors hover:bg-white/[0.16]"
              >
                <PlaylistCover playlist={playlist} className="h-14 w-14 rounded-none" iconSize={18} />
                <span className="truncate text-sm font-bold text-white">{playlist.name}</span>
              </Link>
            ))}

            {/* Recently Played Fillers */}
            {playlists.length < 5 &&
              recentlyPlayedTracks.slice(0, Math.max(0, 5 - playlists.length)).map((track) => {
                const isCurrent = playerState.currentTrack?.id === track.id;
                return (
                  <button
                    key={`quick-${track.id}`}
                    type="button"
                    onClick={() => void handlePlayTrack(track)}
                    className="group flex h-14 items-center gap-3 overflow-hidden rounded-md bg-white/[0.07] pr-3 text-left transition-colors hover:bg-white/[0.16]"
                  >
                    <img
                      src={track.imageUrl}
                      alt={track.title}
                      className="h-14 w-14 shrink-0 object-cover"
                    />
                    <span
                      className={`min-w-0 flex-1 truncate text-sm font-bold ${
                        isCurrent ? 'text-[#1ED760]' : 'text-white'
                      }`}
                    >
                      {track.title}
                    </span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1ED760] text-black opacity-0 shadow-play-btn transition-all group-hover:opacity-100">
                      {isCurrent && playerState.isPlaying ? (
                        <Pause size={16} fill="currentColor" />
                      ) : (
                        <Play size={16} fill="currentColor" className="ml-0.5" />
                      )}
                    </span>
                  </button>
                );
              })}
          </div>
        </section>
      )}

      {/* Pinterest-Style Visual Discovery Masonry */}
      {(activeFilter === 'all' || activeFilter === 'pins') && (
        <section className="mb-9">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Made for {user?.username?.split(' ')[0] || 'you'}
            </h2>
          </div>

          {loadingFeed && pinTracks.length === 0 ? (
            <div className="columns-2 gap-4 space-y-4 sm:columns-3 xl:columns-5">
              {Array.from({ length: 10 }).map((_, idx) => (
                <div
                  key={idx}
                  className={`animate-pulse rounded-2xl bg-[#1F1F1F] ${
                    idx % 3 === 0 ? 'h-60' : idx % 2 === 0 ? 'h-48' : 'h-72'
                  }`}
                />
              ))}
            </div>
          ) : (
            <div className="columns-2 gap-4 space-y-4 sm:columns-3 xl:columns-5">
              {pinTracks.map((track, idx) => {
                const isCurrent = playerState.currentTrack?.id === track.id;
                const isLiked = likedTracks.some((item) => item.id === track.id);
                const aspectClass =
                  idx % 5 === 0
                    ? 'aspect-[3/4]'
                    : idx % 3 === 0
                      ? 'aspect-[4/5]'
                      : 'aspect-square';

                return (
                  <div key={`pin-${track.id}`} className="group break-inside-avoid">
                    <div
                      onClick={() => void handlePlayTrack(track)}
                      className={`relative w-full cursor-pointer overflow-hidden rounded-2xl bg-[#181818] ${aspectClass}`}
                    >
                      <img
                        src={track.imageUrl}
                        alt={track.title}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />

                      {/* Clean Pinterest Hover Overlay */}
                      <div className="absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/35" />

                      {/* Top Bar: Queue + Pinterest Save Pill */}
                      <div className="absolute left-2.5 right-2.5 top-2.5 flex items-center justify-between opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            addToQueue(track);
                          }}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-black/75 text-white backdrop-blur-sm hover:bg-black"
                          title="Add to queue"
                        >
                          <ListPlus size={15} />
                        </button>

                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            toggleLikeTrack(track);
                          }}
                          className={`rounded-full px-3 py-1 text-xs font-bold shadow transition-transform active:scale-95 ${
                            isLiked
                              ? 'bg-black/80 text-white'
                              : 'bg-[#E60023] text-white hover:bg-[#cc001f]'
                          }`}
                        >
                          {isLiked ? 'Saved' : 'Save'}
                        </button>
                      </div>

                      {/* Bottom-Right Spotify Play Button */}
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          void handlePlayTrack(track);
                        }}
                        className={`absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#1ED760] text-black shadow-play-btn transition-all duration-200 hover:scale-105 hover:bg-[#3BE477] ${
                          isCurrent && playerState.isPlaying
                            ? 'translate-y-0 opacity-100'
                            : 'translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100'
                        }`}
                        title="Play"
                      >
                        {isCurrent && playerState.isPlaying ? (
                          <Pause size={18} fill="currentColor" />
                        ) : (
                          <Play size={18} fill="currentColor" className="ml-0.5" />
                        )}
                      </button>

                      {isCurrent && playerState.isPlaying && (
                        <div className="absolute bottom-3 left-3 flex h-7 items-center rounded-full bg-black/75 px-2.5">
                          <Equalizer className="h-3" />
                        </div>
                      )}
                    </div>

                    {/* Minimal Pinterest Caption Below Pin */}
                    <div className="mt-2 px-0.5">
                      <p
                        className={`truncate text-sm font-semibold ${
                          isCurrent ? 'text-[#1ED760]' : 'text-white'
                        }`}
                      >
                        {track.title}
                      </p>
                      <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Spotify Horizontal Shelf: Trending */}
      {(activeFilter === 'all' || activeFilter === 'trending') && trendingTracks.length > 0 && (
        <section>
          <h2 className="font-display mb-4 text-xl font-bold tracking-tight text-white">
            Trending now
          </h2>
          <div className="flex gap-4 overflow-x-auto pb-2 no-scrollbar">
            {trendingTracks.slice(0, 12).map((track) => {
              const isCurrent = playerState.currentTrack?.id === track.id;
              return (
                <button
                  key={`trend-${track.id}`}
                  type="button"
                  onClick={() => void handlePlayTrack(track)}
                  className="group w-44 shrink-0 rounded-lg bg-[#181818] p-3.5 text-left transition-colors hover:bg-[#282828]"
                >
                  <div className="relative mb-3 aspect-square overflow-hidden rounded-md shadow-md">
                    <img
                      src={track.imageUrl}
                      alt={track.title}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-2 right-2 flex h-11 w-11 translate-y-2 items-center justify-center rounded-full bg-[#1ED760] text-black opacity-0 shadow-play-btn transition-all group-hover:translate-y-0 group-hover:opacity-100">
                      {isCurrent && playerState.isPlaying ? (
                        <Pause size={18} fill="currentColor" />
                      ) : (
                        <Play size={18} fill="currentColor" className="ml-0.5" />
                      )}
                    </span>
                  </div>
                  <p className={`truncate text-sm font-bold ${isCurrent ? 'text-[#1ED760]' : 'text-white'}`}>
                    {track.title}
                  </p>
                  <p className="mt-1 truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
