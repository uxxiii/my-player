import type { Playlist, Track } from '../types';

export const API_BASE = import.meta.env.VITE_API_BASE || 'https://my-player-tj2q.onrender.com/api';

const request = async <T>(path: string, init?: RequestInit, timeoutMs = 8000): Promise<T> => {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      ...init,
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || `Request failed (${response.status})`);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json() as Promise<T>;
  } finally {
    window.clearTimeout(timer);
  }
};

interface RawItunesItem {
  trackId?: number;
  collectionId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  trackTimeMillis?: number;
  artworkUrl100?: string;
  previewUrl?: string;
}

const fetchItunesDirect = async (term: string, limit = 25): Promise<Track[]> => {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&media=music&entity=song&limit=${limit}`;
  const response = await fetch(url);
  if (!response.ok) return [];
  const data = (await response.json()) as { results?: RawItunesItem[] };
  return (data.results ?? [])
    .filter((item) => Boolean(item.previewUrl))
    .map((item) => ({
      id: String(item.trackId ?? item.collectionId ?? Math.random()),
      title: item.trackName ?? item.collectionName ?? 'Unknown',
      artist: item.artistName ?? 'Unknown',
      album: item.collectionName ?? 'Unknown',
      duration: Math.floor((item.trackTimeMillis ?? 30000) / 1000),
      imageUrl: item.artworkUrl100?.replace('100x100', '600x600') ?? '',
      audioUrl: item.previewUrl,
      preview_url: item.previewUrl,
      playbackType: 'preview' as const,
      sourceLabel: 'YouTube Music',
    }));
};

export const api = {
  health: () => request<{ ok: boolean }>('/health'),

  getTrendingTracks: async () => {
    try {
      const res = await request<{ tracks: Track[] }>('/tracks/trending', undefined, 4000);
      if (res.tracks.length > 0) return res;
    } catch {
      // fall through to direct iTunes
    }
    const tracks = await fetchItunesDirect('top global hits', 24);
    return { tracks };
  },

  searchTracks: async (q: string) => {
    try {
      const res = await request<{ tracks: Track[] }>(`/search?q=${encodeURIComponent(q)}`, undefined, 4000);
      if (res.tracks.length > 0) return res;
    } catch {
      // fall through to direct iTunes
    }
    const tracks = await fetchItunesDirect(q, 30);
    return { tracks };
  },

  getRecommendations: async (artist: string) => {
    try {
      return await request<{ tracks: Track[] }>(
        `/recommendations?artist=${encodeURIComponent(artist)}`,
        undefined,
        4000
      );
    } catch {
      const tracks = await fetchItunesDirect(artist || 'popular', 20);
      return { tracks };
    }
  },

  getRelatedRecommendations: async (payload: {
    artist?: string;
    title?: string;
    album?: string;
    seedArtists?: string[];
    seedTitles?: string[];
    excludeTrackIds?: string[];
  }) => {
    try {
      return await request<{ tracks: Track[] }>(
        '/recommendations/related',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        },
        4000
      );
    } catch {
      const term = payload.artist || payload.seedArtists?.[0] || 'top hits';
      const tracks = await fetchItunesDirect(term, 20);
      return { tracks };
    }
  },

  resolveYouTubeTrack: async (title: string, artist: string) => {
    try {
      const res = await request<{ track: Track | null; error?: string; debug?: unknown }>(
        '/resolve-youtube-track',
        {
          method: 'POST',
          body: JSON.stringify({ title, artist }),
        },
        12000
      );
      if (res.track) return res;
    } catch {
      // backend offline or timed out — fall through to direct iTunes preview lookup
    }

    // Client-side fallback so tracks without preview_url (like imported Spotify tracks) still play!
    try {
      const itunesMatches = await fetchItunesDirect(`${title} ${artist}`, 3);
      if (itunesMatches[0]) {
        return { track: itunesMatches[0], error: undefined };
      }
    } catch {
      // ignore
    }

    return { track: null, error: 'No playable source found' };
  },

  saveManualYouTubeSource: (
    track: Pick<Track, 'title' | 'artist' | 'album' | 'duration' | 'imageUrl'>,
    youtubeUrl: string
  ) =>
    request<{ track: Track }>('/track-overrides/manual-youtube', {
      method: 'POST',
      body: JSON.stringify({
        ...track,
        youtubeUrl,
      }),
    }),

  getPlaylists: (userId?: string) => {
    const url = userId ? `/playlists?userId=${encodeURIComponent(userId)}` : '/playlists';
    return request<{ playlists: Playlist[] }>(url, undefined, 4000);
  },

  createPlaylist: (payload: { name: string; description?: string; imageUrl?: string; userId?: string }) =>
    request<{ playlist: Playlist }>('/playlists', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updatePlaylist: (
    playlistId: string,
    payload: Partial<Pick<Playlist, 'name' | 'description' | 'imageUrl'>>,
    userId?: string
  ) =>
    request<{ playlist: Playlist }>(`/playlists/${playlistId}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...payload, userId }),
    }),

  deletePlaylist: (playlistId: string, userId?: string) =>
    request<void>(`/playlists/${playlistId}`, {
      method: 'DELETE',
      body: JSON.stringify({ userId }),
    }),

  addTrackToPlaylist: (playlistId: string, track: Track, userId?: string) =>
    request<{ playlist: Playlist }>(`/playlists/${playlistId}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ track, userId }),
    }),

  removeTrackFromPlaylist: (playlistId: string, trackId: string, userId?: string) =>
    request<{ playlist: Playlist }>(`/playlists/${playlistId}/tracks/${trackId}`, {
      method: 'DELETE',
      body: JSON.stringify({ userId }),
    }),

  getLyrics: async (artist: string, title: string): Promise<{ lyrics: string; syncedLyrics: string | null }> => {
    const clean = (value: string) =>
      value
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\b(feat|ft)\.?\b.*$/i, ' ')
        .replace(/\s*-\s*(remaster|live|acoustic|radio edit|single version).*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();

    const cleanArtist = clean(artist);
    const cleanTitle = clean(title);

    // 1. Try direct LRCLIB first (fast, CORS-enabled, returns time-synced LRC!)
    try {
      const exact = await fetch(
        `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(cleanTitle)}`
      );
      if (exact.ok) {
        const data = (await exact.json()) as { plainLyrics?: string; syncedLyrics?: string | null };
        if (data.syncedLyrics || data.plainLyrics) {
          return { lyrics: data.plainLyrics ?? '', syncedLyrics: data.syncedLyrics ?? null };
        }
      }

      const search = await fetch(
        `https://lrclib.net/api/search?q=${encodeURIComponent(`${cleanTitle} ${cleanArtist}`)}`
      );
      if (search.ok) {
        const items = (await search.json()) as { plainLyrics?: string; syncedLyrics?: string | null }[];
        const best =
          items.find((item) => Boolean(item?.syncedLyrics)) ??
          items.find((item) => Boolean(item?.plainLyrics));
        if (best) {
          return { lyrics: best.plainLyrics ?? '', syncedLyrics: best.syncedLyrics ?? null };
        }
      }
    } catch {
      // fall through to backend
    }

    // 2. Fallback to backend /api/lyrics
    const fallback = await request<{ lyrics: string; syncedLyrics?: string | null }>(
      `/lyrics?artist=${encodeURIComponent(cleanArtist)}&title=${encodeURIComponent(cleanTitle)}`
    );
    return { lyrics: fallback.lyrics ?? '', syncedLyrics: fallback.syncedLyrics ?? null };
  },

  importSpotifyPlaylist: (url: string) =>
    request<{
      playlist: {
        name: string;
        description: string;
        imageUrl: string;
        tracks: Track[];
      };
    }>(
      '/import/spotify-playlist',
      {
        method: 'POST',
        body: JSON.stringify({ url }),
      },
      30000
    ),
};
