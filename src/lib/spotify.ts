import type { Playlist, Track } from '../types';

const SPOTIFY_CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID?.trim() || '';
const SPOTIFY_REDIRECT_URI =
  import.meta.env.VITE_SPOTIFY_REDIRECT_URI?.trim() ||
  (typeof window !== 'undefined' ? `${window.location.origin}/callback` : 'http://127.0.0.1:5173/callback');

const TOKEN_STORAGE_KEY = 'myplayer_spotify_token';
const VERIFIER_STORAGE_KEY = 'myplayer_spotify_verifier';

const SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-library-read',
  'user-library-modify',
  'playlist-read-private',
  'playlist-read-collaborative',
  'user-top-read',
  'user-read-recently-played',
].join(' ');

export interface SpotifyTokenBundle {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

export interface SpotifyProfile {
  id: string;
  display_name: string;
  email?: string;
  product?: string;
  images?: { url: string }[];
}

export const isSpotifyConfigured = Boolean(SPOTIFY_CLIENT_ID);

const generateRandomString = (length: number): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const values = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values, (v) => chars[v % chars.length]).join('');
};

const sha256 = async (plain: string): Promise<ArrayBuffer> => {
  const data = new TextEncoder().encode(plain);
  return window.crypto.subtle.digest('SHA-256', data);
};

const base64UrlEncode = (input: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(input)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

export const getStoredSpotifyToken = (): SpotifyTokenBundle | null => {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SpotifyTokenBundle;
  } catch {
    return null;
  }
};

export const saveSpotifyToken = (bundle: SpotifyTokenBundle | null) => {
  if (typeof window === 'undefined') return;
  if (!bundle) {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    return;
  }
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(bundle));
};

export const startSpotifyLogin = async (): Promise<void> => {
  if (!SPOTIFY_CLIENT_ID) {
    throw new Error('VITE_SPOTIFY_CLIENT_ID is not configured.');
  }

  const codeVerifier = generateRandomString(64);
  const hashed = await sha256(codeVerifier);
  const codeChallenge = base64UrlEncode(hashed);

  localStorage.setItem(VERIFIER_STORAGE_KEY, codeVerifier);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: SPOTIFY_CLIENT_ID,
    scope: SCOPES,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    redirect_uri: SPOTIFY_REDIRECT_URI,
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
};

const inflightExchanges = new Map<string, Promise<SpotifyTokenBundle>>();

export const exchangeSpotifyCode = async (code: string): Promise<SpotifyTokenBundle> => {
  const existing = inflightExchanges.get(code);
  if (existing) return existing;

  const promise = (async () => {
    const verifier = localStorage.getItem(VERIFIER_STORAGE_KEY);
    if (!verifier) {
      const cached = getStoredSpotifyToken();
      if (cached && Date.now() < cached.expiresAt) {
        return cached;
      }
      throw new Error('Missing PKCE verifier. Please try connecting Spotify again.');
    }

    const body = new URLSearchParams({
      client_id: SPOTIFY_CLIENT_ID,
      grant_type: 'authorization_code',
      code,
      redirect_uri: SPOTIFY_REDIRECT_URI,
      code_verifier: verifier,
    });

    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Spotify token exchange failed: ${text}`);
    }

    const data = await response.json();
    const bundle: SpotifyTokenBundle = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 - 60_000,
    };

    localStorage.removeItem(VERIFIER_STORAGE_KEY);
    saveSpotifyToken(bundle);
    return bundle;
  })();

  inflightExchanges.set(code, promise);
  return promise;
};

export const refreshSpotifyToken = async (refreshToken: string): Promise<SpotifyTokenBundle | null> => {
  const body = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
  });

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    saveSpotifyToken(null);
    return null;
  }

  const data = await response.json();
  const bundle: SpotifyTokenBundle = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || refreshToken,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000 - 60_000,
  };
  saveSpotifyToken(bundle);
  return bundle;
};

export const getValidSpotifyToken = async (): Promise<string | null> => {
  const stored = getStoredSpotifyToken();
  if (!stored) return null;

  if (Date.now() < stored.expiresAt) {
    return stored.accessToken;
  }

  if (stored.refreshToken) {
    const refreshed = await refreshSpotifyToken(stored.refreshToken);
    return refreshed?.accessToken ?? null;
  }

  saveSpotifyToken(null);
  return null;
};

const spotifyFetch = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const token = await getValidSpotifyToken();
  if (!token) {
    throw new Error('Not connected to Spotify');
  }

  const response = await fetch(`https://api.spotify.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (response.status === 204) {
    return undefined as T;
  }

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Spotify API error (${response.status}): ${text}`);
  }

  return response.json() as Promise<T>;
};

interface RawSpotifyTrack {
  id: string;
  uri: string;
  name: string;
  duration_ms: number;
  preview_url?: string | null;
  artists?: { name: string }[];
  album?: {
    name: string;
    images?: { url: string }[];
  };
}

export const mapSpotifyTrack = (item: RawSpotifyTrack): Track => ({
  id: `spotify:${item.id}`,
  title: item.name,
  artist: (item.artists ?? []).map((a) => a.name).join(', ') || 'Unknown Artist',
  album: item.album?.name ?? 'Spotify',
  duration: Math.floor((item.duration_ms ?? 0) / 1000),
  imageUrl: item.album?.images?.[0]?.url ?? item.album?.images?.[1]?.url ?? '',
  preview_url: item.preview_url ?? undefined,
  spotifyUri: item.uri,
  playbackType: 'spotify',
  sourceLabel: 'Spotify Premium',
});

export const spotifyApi = {
  getProfile: () => spotifyFetch<SpotifyProfile>('/me'),

  async searchTracks(query: string, limit = 25): Promise<Track[]> {
    const data = await spotifyFetch<{ tracks?: { items?: RawSpotifyTrack[] } }>(
      `/search?q=${encodeURIComponent(query)}&type=track&limit=${limit}`
    );
    return (data.tracks?.items ?? []).filter((t) => Boolean(t?.id)).map(mapSpotifyTrack);
  },

  async getSavedTracks(limit = 30): Promise<Track[]> {
    const data = await spotifyFetch<{ items?: { track: RawSpotifyTrack }[] }>(
      `/me/tracks?limit=${limit}`
    );
    return (data.items ?? []).filter((i) => Boolean(i?.track?.id)).map((i) => mapSpotifyTrack(i.track));
  },

  async getTopTracks(limit = 20): Promise<Track[]> {
    const data = await spotifyFetch<{ items?: RawSpotifyTrack[] }>(
      `/me/top/tracks?limit=${limit}&time_range=short_term`
    );
    return (data.items ?? []).filter((t) => Boolean(t?.id)).map(mapSpotifyTrack);
  },

  async getUserPlaylists(limit = 30): Promise<Playlist[]> {
    const data = await spotifyFetch<{
      items?: {
        id: string;
        name: string;
        description?: string;
        images?: { url: string }[];
        owner?: { id: string };
        tracks?: { total?: number };
      }[];
    }>(`/me/playlists?limit=${limit}`);

    return (data.items ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description || '',
      imageUrl: p.images?.[0]?.url || '',
      ownerId: p.owner?.id,
      tracks: [],
      createdAt: new Date().toISOString(),
    }));
  },

  async getPlaylistWithTracks(playlistId: string): Promise<{
    name: string;
    description: string;
    imageUrl: string;
    tracks: Track[];
  }> {
    const meta = await spotifyFetch<{
      name?: string;
      description?: string;
      images?: { url: string }[];
    }>(`/playlists/${encodeURIComponent(playlistId)}?fields=name,description,images`);

    const allTracks: Track[] = [];
    let offset = 0;
    const limit = 100;

    while (offset < 2000) {
      const page = await spotifyFetch<{
        items?: { track?: RawSpotifyTrack | null }[];
        next?: string | null;
      }>(
        `/playlists/${encodeURIComponent(playlistId)}/tracks?limit=${limit}&offset=${offset}&fields=items(track(id,uri,name,duration_ms,preview_url,artists(name),album(name,images))),next`
      );

      const pageTracks = (page.items ?? [])
        .map((item) => item?.track)
        .filter((t): t is RawSpotifyTrack => Boolean(t?.id))
        .map(mapSpotifyTrack);

      allTracks.push(...pageTracks);

      if (!page.next || (page.items?.length ?? 0) < limit) {
        break;
      }
      offset += limit;
    }

    return {
      name: meta.name || 'Imported Spotify Playlist',
      description: meta.description || `Imported from Spotify (${allTracks.length} tracks)`,
      imageUrl: meta.images?.[0]?.url || '',
      tracks: allTracks,
    };
  },

  async playUriOnDevice(deviceId: string, uris: string[]) {
    await spotifyFetch(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
      method: 'PUT',
      body: JSON.stringify({ uris }),
    });
  },
};

let sdkPromise: Promise<void> | null = null;

export const loadSpotifyPlaybackSDK = (): Promise<void> => {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.Spotify?.Player) return Promise.resolve();
  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise<void>((resolve, reject) => {
    window.onSpotifyWebPlaybackSDKReady = () => resolve();
    const existing = document.querySelector<HTMLScriptElement>('script[data-spotify-sdk="true"]');
    if (existing) return;

    const script = document.createElement('script');
    script.src = 'https://sdk.scdn.co/spotify-player.js';
    script.async = true;
    script.dataset.spotifySdk = 'true';
    script.onerror = () => reject(new Error('Failed to load Spotify Web Playback SDK'));
    document.body.appendChild(script);
  });

  return sdkPromise;
};
