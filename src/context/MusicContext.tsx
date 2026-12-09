import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type {
  PlayerState,
  Playlist,
  RepeatMode,
  RightPanelTab,
  ScrobbleEntry,
  Track,
  User,
  UserPreferences,
} from '../types';
import { api, API_BASE } from '../lib/api';
import { buildSmartQueue } from '../lib/discovery';
import { isSupabaseConfigured, supabase, supabaseDb } from '../lib/supabase';
import {
  getValidSpotifyToken,
  isSpotifyConfigured,
  loadSpotifyPlaybackSDK,
  saveSpotifyToken,
  spotifyApi,
  startSpotifyLogin,
  type SpotifyProfile,
} from '../lib/spotify';

const USER_STORAGE_KEY = 'myplayer_user';
const LIKED_TRACKS_STORAGE_KEY = 'myplayer_liked_tracks';
const RECENT_SCROBBLES_STORAGE_KEY = 'myplayer_recent_scrobbles';
const PREFERENCES_STORAGE_KEY = 'myplayer_preferences';
const LOCAL_PLAYLISTS_STORAGE_KEY = 'myplayer_local_playlists';

const DEFAULT_PREFERENCES: UserPreferences = {
  ambientGlow: true,
  autoPlay: true,
  notifications: true,
};

const INITIAL_PLAYER_STATE: PlayerState = {
  currentTrack: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: 75,
  isMuted: false,
  queue: [],
  userQueue: [],
  queueSource: 'Up Next',
  currentIndex: 0,
  playbackMode: null,
  isShuffled: false,
  repeatMode: 'off',
};

const fisherYatesShuffle = <T,>(items: T[]): T[] => {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

interface MusicContextType {
  playerState: PlayerState;
  playTrack: (track: Track) => void;
  pauseTrack: () => void;
  resumeTrack: () => void;
  togglePlayPause: () => void;
  nextTrack: () => void;
  previousTrack: () => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  setCurrentTime: (time: number) => void;
  setQueue: (tracks: Track[], startIndex?: number, sourceLabel?: string) => void;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  removeFromUserQueue: (index: number) => void;
  reorderUserQueue: (fromIndex: number, toIndex: number) => void;
  playFromQueue: (index: number) => void;
  playFromUserQueue: (index: number) => void;
  clearUserQueue: () => void;
  clearUpcomingQueue: () => void;
  startTrackRadio: (track: Track) => Promise<void>;
  toggleShuffle: () => void;
  cycleRepeatMode: () => void;
  recentScrobbles: ScrobbleEntry[];
  registerYouTubeHost: (element: HTMLDivElement | null) => void;

  // UI & panel state
  rightPanelTab: RightPanelTab;
  setRightPanelTab: (tab: RightPanelTab) => void;
  isRightPanelOpen: boolean;
  setRightPanelOpen: (open: boolean) => void;
  toggleRightPanel: (tab?: RightPanelTab) => void;
  isExpandedPlayerOpen: boolean;
  setExpandedPlayerOpen: (open: boolean) => void;
  toastMessage: string | null;
  showToast: (message: string) => void;

  // Preferences
  preferences: UserPreferences;
  updatePreferences: (updates: Partial<UserPreferences>) => void;

  // Cloud & Spotify Integrations
  supabaseUserId: string | null;
  isSupabaseReady: boolean;
  spotifyProfile: SpotifyProfile | null;
  spotifyDeviceId: string | null;
  isSpotifyConnected: boolean;
  connectSpotify: () => Promise<void>;
  disconnectSpotify: () => void;
  refreshSpotifyConnection: () => Promise<void>;
  signOutAll: () => Promise<void>;

  // Playlists
  playlists: Playlist[];
  createPlaylist: (name: string, description?: string, imageUrl?: string, initialTracks?: Track[]) => Promise<Playlist>;
  updatePlaylist: (id: string, updates: Partial<Pick<Playlist, 'name' | 'description' | 'imageUrl'>>) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => Promise<void>;
  saveManualYouTubeSource: (track: Track, youtubeUrl: string) => Promise<Track>;

  // Auth & likes
  user: User | null;
  setUser: (user: User | null) => void;
  isAuthenticated: boolean;
  likedTracks: Track[];
  isTrackLiked: (trackId: string) => boolean;
  toggleLikeTrack: (track: Track) => void;
}

const MusicContext = createContext<MusicContextType | undefined>(undefined);

const loadJson = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;

  const raw = localStorage.getItem(key);
  if (!raw) return fallback;

  try {
    return JSON.parse(raw) as T;
  } catch (error) {
    console.error(`Failed to read ${key}:`, error);
    return fallback;
  }
};

export const MusicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const audioRef = useRef<HTMLAudioElement>(new Audio());
  const youtubePlayerRef = useRef<YT.Player | null>(null);
  const youtubeHostRef = useRef<HTMLDivElement | null>(null);
  const youtubeScriptPromiseRef = useRef<Promise<void> | null>(null);
  const youtubeProgressTimerRef = useRef<number | null>(null);

  // Spotify Web Playback SDK refs
  const spotifyPlayerRef = useRef<SpotifyWebPlayer | null>(null);
  const spotifyDeviceIdRef = useRef<string | null>(null);
  const spotifyProgressTimerRef = useRef<number | null>(null);
  const spotifyLastStateRef = useRef<{
    paused: boolean;
    position: number;
    duration: number;
    uri: string | null;
    endedHandledForUri: string | null;
  }>({ paused: true, position: 0, duration: 0, uri: null, endedHandledForUri: null });

  const youtubeFallbackIdsRef = useRef<string[]>([]);
  const startAudioTrackRef = useRef<(track: Track, indexOverride?: number) => boolean>(() => false);
  const startTrackRef = useRef<(track: Track, indexOverride?: number) => void>(() => undefined);
  const handleTrackEndedRef = useRef<() => void>(() => undefined);
  const playerStateRef = useRef<PlayerState>(INITIAL_PLAYER_STATE);
  const unshuffledQueueRef = useRef<Track[]>([]);
  const lastVolumeRef = useRef<number>(75);
  const lastScrobbledKeyRef = useRef<string | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);

  const [playerState, setPlayerState] = useState<PlayerState>(INITIAL_PLAYER_STATE);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [user, setUser] = useState<User | null>(() => loadJson<User | null>(USER_STORAGE_KEY, null));
  const [supabaseUserId, setSupabaseUserId] = useState<string | null>(null);
  const [spotifyProfile, setSpotifyProfile] = useState<SpotifyProfile | null>(null);
  const [spotifyDeviceId, setSpotifyDeviceId] = useState<string | null>(null);

  const [likedTracks, setLikedTracks] = useState<Track[]>(() => loadJson<Track[]>(LIKED_TRACKS_STORAGE_KEY, []));
  const [recentScrobbles, setRecentScrobbles] = useState<ScrobbleEntry[]>(() =>
    loadJson<ScrobbleEntry[]>(RECENT_SCROBBLES_STORAGE_KEY, [])
  );
  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...loadJson<Partial<UserPreferences>>(PREFERENCES_STORAGE_KEY, {}),
  }));

  const [rightPanelTab, setRightPanelTab] = useState<RightPanelTab>('now');
  const [isRightPanelOpen, setRightPanelOpen] = useState(true);
  const [isExpandedPlayerOpen, setExpandedPlayerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimeoutRef.current) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  const updatePreferences = useCallback(
    (updates: Partial<UserPreferences>) => {
      setPreferences((prev) => {
        const next = { ...prev, ...updates };
        if (typeof window !== 'undefined') {
          localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(next));
        }
        if (supabaseUserId && user) {
          void supabaseDb.upsertProfile(supabaseUserId, {
            username: user.username,
            email: user.email,
            avatar_url: user.profileImage,
            preferences: next,
          });
        }
        return next;
      });
    },
    [supabaseUserId, user]
  );

  // Sync Supabase Auth session & hydrate cloud data
  useEffect(() => {
    if (!supabase) return;

    const hydrateFromSession = async (sessionUser: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null) => {
      if (!sessionUser) {
        setSupabaseUserId(null);
        return;
      }

      setSupabaseUserId(sessionUser.id);
      const metaName =
        typeof sessionUser.user_metadata?.full_name === 'string'
          ? sessionUser.user_metadata.full_name
          : typeof sessionUser.user_metadata?.name === 'string'
            ? sessionUser.user_metadata.name
            : sessionUser.email?.split('@')[0] || 'Listener';
      const metaAvatar =
        typeof sessionUser.user_metadata?.avatar_url === 'string'
          ? sessionUser.user_metadata.avatar_url
          : undefined;

      const existingProfile = await supabaseDb.fetchProfile(sessionUser.id);
      const displayName = existingProfile?.username || metaName;

      if (!existingProfile) {
        await supabaseDb.upsertProfile(sessionUser.id, {
          username: displayName,
          email: sessionUser.email,
          avatar_url: metaAvatar,
          preferences,
        });
      } else if (existingProfile.preferences) {
        setPreferences((prev) => ({ ...prev, ...(existingProfile.preferences as Partial<UserPreferences>) }));
      }

      setUser((prev) => ({
        id: sessionUser.id,
        username: displayName,
        email: sessionUser.email || prev?.email || '',
        profileImage: existingProfile?.avatar_url || metaAvatar || prev?.profileImage,
        playlists: prev?.playlists ?? [],
        likedTracks: prev?.likedTracks ?? [],
        provider: 'local',
      }));

      const [cloudPlaylists, cloudLikes, cloudScrobbles] = await Promise.all([
        supabaseDb.fetchPlaylists(sessionUser.id),
        supabaseDb.fetchLikedTracks(sessionUser.id),
        supabaseDb.fetchScrobbles(sessionUser.id),
      ]);

      setPlaylists(cloudPlaylists);
      if (cloudLikes.length > 0) {
        setLikedTracks(cloudLikes);
        localStorage.setItem(LIKED_TRACKS_STORAGE_KEY, JSON.stringify(cloudLikes));
      }
      if (cloudScrobbles.length > 0) {
        setRecentScrobbles(cloudScrobbles);
        localStorage.setItem(RECENT_SCROBBLES_STORAGE_KEY, JSON.stringify(cloudScrobbles));
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      void hydrateFromSession(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void hydrateFromSession(session?.user ?? null);
    });

    return () => {
      listener.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    playerStateRef.current = playerState;
  }, [playerState]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(RECENT_SCROBBLES_STORAGE_KEY, JSON.stringify(recentScrobbles));
    }
  }, [recentScrobbles]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
      return;
    }
    localStorage.removeItem(USER_STORAGE_KEY);
  }, [user]);

  const updatePlayerState = useCallback((updater: (prev: PlayerState) => PlayerState) => {
    setPlayerState((prev) => {
      const next = updater(prev);
      playerStateRef.current = next;
      return next;
    });
  }, []);

  const pushScrobble = useCallback(
    (track: Track) => {
      const key = `${track.id}:${track.title}:${track.artist}`;
      if (lastScrobbledKeyRef.current === key) return;

      lastScrobbledKeyRef.current = key;
      setRecentScrobbles((prev) =>
        [
          {
            id: `${track.id}-${Date.now()}`,
            playedAt: new Date().toISOString(),
            track,
          },
          ...prev,
        ].slice(0, 20)
      );

      if (supabaseUserId) {
        void supabaseDb.addScrobble(supabaseUserId, track);
      }
    },
    [supabaseUserId]
  );

  // Spotify Web Playback SDK initialization
  const initSpotifyWebPlayer = useCallback(async () => {
    const token = await getValidSpotifyToken();
    if (!token) return;

    try {
      await loadSpotifyPlaybackSDK();
      if (!window.Spotify?.Player || spotifyPlayerRef.current) return;

      const player = new window.Spotify.Player({
        name: 'Uxxify',
        getOAuthToken: (cb) => {
          void getValidSpotifyToken().then((fresh) => {
            if (fresh) cb(fresh);
          });
        },
        volume: (playerStateRef.current.isMuted ? 0 : playerStateRef.current.volume) / 100,
      });

      player.addListener('ready', (payload) => {
        const deviceId = (payload as { device_id?: string })?.device_id ?? null;
        spotifyDeviceIdRef.current = deviceId;
        setSpotifyDeviceId(deviceId);
      });

      player.addListener('not_ready', () => {
        spotifyDeviceIdRef.current = null;
        setSpotifyDeviceId(null);
      });

      player.addListener('player_state_changed', (rawState) => {
        const state = rawState as SpotifyPlaybackState | null;
        if (!state || playerStateRef.current.playbackMode !== 'spotify') return;

        const prevSnap = spotifyLastStateRef.current;
        const currentUri = state.track_window?.current_track?.uri ?? prevSnap.uri;
        const pos = state.position || 0;
        const dur = state.duration || prevSnap.duration || 0;

        // Detect Spotify Web Playback SDK natural end-of-track transition:
        // Previously playing near the track (position > 1.5s), now paused at position 0.
        const reachedEnd =
          !prevSnap.paused &&
          state.paused &&
          pos === 0 &&
          prevSnap.position > 1500 &&
          prevSnap.endedHandledForUri !== currentUri;

        spotifyLastStateRef.current = {
          paused: state.paused,
          position: pos,
          duration: dur,
          uri: currentUri,
          endedHandledForUri: reachedEnd ? currentUri : state.paused ? prevSnap.endedHandledForUri : null,
        };

        updatePlayerState((prev) => ({
          ...prev,
          isPlaying: !state.paused,
          currentTime: pos / 1000,
          duration: dur / 1000 || prev.duration,
        }));

        if (reachedEnd) {
          handleTrackEndedRef.current();
        }
      });

      await player.connect();
      spotifyPlayerRef.current = player;

      if (spotifyProgressTimerRef.current) {
        window.clearInterval(spotifyProgressTimerRef.current);
      }
      spotifyProgressTimerRef.current = window.setInterval(() => {
        if (playerStateRef.current.playbackMode === 'spotify' && playerStateRef.current.isPlaying) {
          void player.getCurrentState().then((st) => {
            if (!st) return;
            if (st.position > 0) {
              spotifyLastStateRef.current.position = st.position;
              spotifyLastStateRef.current.paused = st.paused;
              if (st.duration) spotifyLastStateRef.current.duration = st.duration;
            }
            updatePlayerState((prev) => ({
              ...prev,
              currentTime: (st.position || 0) / 1000,
              duration: (st.duration || 0) / 1000 || prev.duration,
            }));
          });
        }
      }, 600);
    } catch (error) {
      console.error('Spotify SDK init error:', error);
    }
  }, [updatePlayerState]);

  const refreshSpotifyConnection = useCallback(async () => {
    if (!isSpotifyConfigured) return;
    const token = await getValidSpotifyToken();
    if (!token) {
      setSpotifyProfile(null);
      return;
    }

    try {
      const profile = await spotifyApi.getProfile();
      setSpotifyProfile(profile);
      if (profile.product === 'premium') {
        void initSpotifyWebPlayer();
      }
    } catch {
      setSpotifyProfile(null);
    }
  }, [initSpotifyWebPlayer]);

  useEffect(() => {
    let cancelled = false;
    const syncSpotify = async () => {
      if (!isSpotifyConfigured) return;
      const token = await getValidSpotifyToken();
      if (!token || cancelled) return;
      try {
        const profile = await spotifyApi.getProfile();
        if (cancelled) return;
        setSpotifyProfile(profile);
        if (profile.product === 'premium') {
          void initSpotifyWebPlayer();
        }
      } catch {
        if (!cancelled) setSpotifyProfile(null);
      }
    };
    void syncSpotify();
    return () => {
      cancelled = true;
    };
  }, [initSpotifyWebPlayer]);

  const connectSpotify = useCallback(async () => {
    await startSpotifyLogin();
  }, []);

  const disconnectSpotify = useCallback(() => {
    saveSpotifyToken(null);
    spotifyPlayerRef.current?.disconnect();
    spotifyPlayerRef.current = null;
    spotifyDeviceIdRef.current = null;
    setSpotifyDeviceId(null);
    setSpotifyProfile(null);
    showToast('Disconnected Spotify');
  }, [showToast]);

  const signOutAll = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSupabaseUserId(null);
    setUser(null);
  }, []);

  const stopYouTubeProgressTimer = useCallback(() => {
    if (youtubeProgressTimerRef.current) {
      window.clearInterval(youtubeProgressTimerRef.current);
      youtubeProgressTimerRef.current = null;
    }
  }, []);

  const syncYouTubeProgress = useCallback(() => {
    if (!youtubePlayerRef.current) return;

    const currentTime = youtubePlayerRef.current.getCurrentTime() || 0;
    const duration = youtubePlayerRef.current.getDuration() || 0;

    updatePlayerState((prev) => ({
      ...prev,
      currentTime,
      duration: duration || prev.duration,
      playbackMode: 'youtube',
    }));
  }, [updatePlayerState]);

  const startYouTubeProgressTimer = useCallback(() => {
    stopYouTubeProgressTimer();
    youtubeProgressTimerRef.current = window.setInterval(() => {
      syncYouTubeProgress();
    }, 500);
  }, [stopYouTubeProgressTimer, syncYouTubeProgress]);

  const loadYouTubeApi = useCallback(() => {
    if (typeof window === 'undefined') return Promise.resolve();
    if (window.YT?.Player) return Promise.resolve();
    if (youtubeScriptPromiseRef.current) return youtubeScriptPromiseRef.current;

    youtubeScriptPromiseRef.current = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-youtube-iframe-api="true"]');
      const handleReady = () => resolve();

      window.onYouTubeIframeAPIReady = handleReady;

      if (existing) {
        existing.addEventListener('error', () => reject(new Error('Failed to load YouTube player API')), {
          once: true,
        });
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.dataset.youtubeIframeApi = 'true';
      script.onerror = () => reject(new Error('Failed to load YouTube player API'));
      document.body.appendChild(script);
    });

    return youtubeScriptPromiseRef.current;
  }, []);

  const initializeYouTubePlayer = useCallback(async (initialVideoId?: string): Promise<boolean> => {
    if (!youtubeHostRef.current) return false;
    if (youtubePlayerRef.current) return true;

    await loadYouTubeApi();
    if (!window.YT?.Player || !youtubeHostRef.current) return false;

    await new Promise<void>((resolve) => {
      youtubePlayerRef.current = new window.YT!.Player(youtubeHostRef.current!, {
        width: '200',
        height: '200',
        ...(initialVideoId ? { videoId: initialVideoId } : {}),
        playerVars: {
          autoplay: 1,
          controls: 0,
          disablekb: 1,
          enablejsapi: 1,
          modestbranding: 1,
          origin: window.location.origin,
          playsinline: 1,
          rel: 0,
        },
        events: {
          onReady: (event) => {
            const { volume, isMuted } = playerStateRef.current;
            event.target.setVolume(isMuted ? 0 : volume);
            event.target.setPlaybackRate?.(1);
            resolve();
          },
          onStateChange: (event) => {
            if (event.data === window.YT!.PlayerState.PLAYING) {
              startYouTubeProgressTimer();
              syncYouTubeProgress();
              updatePlayerState((prev) => ({
                ...prev,
                isPlaying: true,
                playbackMode: 'youtube',
              }));
              return;
            }

            if (event.data === window.YT!.PlayerState.PAUSED) {
              syncYouTubeProgress();
              stopYouTubeProgressTimer();
              updatePlayerState((prev) => ({
                ...prev,
                isPlaying: false,
                playbackMode: 'youtube',
              }));
              return;
            }

            if (event.data === window.YT!.PlayerState.ENDED) {
              stopYouTubeProgressTimer();
              handleTrackEndedRef.current();
            }
          },
          onError: (event) => {
            console.warn('YouTube IFrame error code:', event.data, 'remaining fallbacks:', youtubeFallbackIdsRef.current.length);
            stopYouTubeProgressTimer();
            const nextFallbackId = youtubeFallbackIdsRef.current.shift();
            if (nextFallbackId && youtubePlayerRef.current) {
              youtubePlayerRef.current.loadVideoById(nextFallbackId);
              youtubePlayerRef.current.setPlaybackRate?.(1);
              youtubePlayerRef.current.playVideo();
              return;
            }
            const cur = playerStateRef.current.currentTrack;
            if (cur && (cur.preview_url || cur.audioUrl)) {
              showToast(`YouTube embed blocked (err ${event.data}) — playing 30s preview`);
              startAudioTrackRef.current(cur, playerStateRef.current.currentIndex);
              return;
            }
            updatePlayerState((prev) => ({
              ...prev,
              isPlaying: false,
            }));
          },
        },
      });
    });

    return true;
  }, [loadYouTubeApi, showToast, startYouTubeProgressTimer, stopYouTubeProgressTimer, syncYouTubeProgress, updatePlayerState]);

  const registerYouTubeHost = useCallback((element: HTMLDivElement | null) => {
    youtubeHostRef.current = element;
  }, []);

  const pauseAllOtherEngines = useCallback((except: 'audio' | 'youtube' | 'spotify') => {
    if (except !== 'audio') {
      audioRef.current.pause();
    }
    if (except !== 'youtube' && youtubePlayerRef.current) {
      youtubePlayerRef.current.pauseVideo();
    }
    if (except !== 'spotify' && spotifyPlayerRef.current) {
      void spotifyPlayerRef.current.pause().catch(() => undefined);
    }
  }, []);

  const cacheResolvedTrack = useCallback(
    (track: Track) => {
      updatePlayerState((prev) => ({
        ...prev,
        currentTrack: prev.currentTrack?.id === track.id ? { ...prev.currentTrack, ...track } : prev.currentTrack,
        queue: prev.queue.map((item) => (item.id === track.id ? { ...item, ...track } : item)),
      }));

      setLikedTracks((prev) => {
        const next = prev.map((item) => (item.id === track.id ? { ...item, ...track } : item));
        if (typeof window !== 'undefined') {
          localStorage.setItem(LIKED_TRACKS_STORAGE_KEY, JSON.stringify(next));
        }
        return next;
      });

      setPlaylists((prev) =>
        prev.map((playlist) => ({
          ...playlist,
          tracks: playlist.tracks.map((item) => (item.id === track.id ? { ...item, ...track } : item)),
        }))
      );
    },
    [updatePlayerState]
  );

  const resolveTrackForPlayback = useCallback(
    async (track: Track) => {
      if (track.youtubeVideoId || (track.playbackType === 'full_audio' && !!track.audioUrl)) {
        return track;
      }

      try {
        const response = await api.resolveYouTubeTrack(track.title, track.artist);
        const resolvedYouTubeTrack = response.track;

        if (!resolvedYouTubeTrack) {
          return track;
        }

        const mergedTrack: Track = {
          ...track,
          youtubeVideoId: resolvedYouTubeTrack.youtubeVideoId ?? track.youtubeVideoId,
          youtubeFallbackIds: resolvedYouTubeTrack.youtubeFallbackIds ?? track.youtubeFallbackIds,
          audioUrl: resolvedYouTubeTrack.audioUrl ?? track.audioUrl,
          preview_url: track.preview_url ?? resolvedYouTubeTrack.preview_url,
          playbackType: resolvedYouTubeTrack.playbackType ?? track.playbackType,
          sourceLabel: resolvedYouTubeTrack.sourceLabel ?? track.sourceLabel,
          // Always preserve clean official song metadata (never replace with YouTube upload title/channel)
          id: track.id,
          title: track.title,
          artist: track.artist,
          album: track.album || resolvedYouTubeTrack.album,
          imageUrl: track.imageUrl || resolvedYouTubeTrack.imageUrl,
          duration: track.duration || resolvedYouTubeTrack.duration,
        };

        cacheResolvedTrack(mergedTrack);
        return mergedTrack;
      } catch (error) {
        console.error('Failed to resolve YouTube track for playback:', error);
        return track;
      }
    },
    [cacheResolvedTrack]
  );

  const startSpotifyTrack = useCallback(
    async (track: Track, indexOverride?: number): Promise<boolean> => {
      const deviceId = spotifyDeviceIdRef.current;
      if (!deviceId || !track.spotifyUri) return false;

      try {
        pauseAllOtherEngines('spotify');
        spotifyLastStateRef.current = {
          paused: false,
          position: 0,
          duration: (track.duration || 0) * 1000,
          uri: track.spotifyUri,
          endedHandledForUri: null,
        };
        await spotifyApi.playUriOnDevice(deviceId, [track.spotifyUri]);

        updatePlayerState((prev) => {
          const queueIndex = prev.queue.findIndex((item) => item.id === track.id);
          return {
            ...prev,
            currentTrack: track,
            isPlaying: true,
            currentTime: 0,
            duration: track.duration || prev.duration,
            currentIndex: indexOverride ?? (queueIndex >= 0 ? queueIndex : prev.currentIndex),
            playbackMode: 'spotify',
          };
        });

        pushScrobble(track);
        return true;
      } catch (error) {
        console.error('Spotify playback failed, falling back:', error);
        return false;
      }
    },
    [pauseAllOtherEngines, pushScrobble, updatePlayerState]
  );

  const startYouTubeTrack = useCallback(
    async (track: Track, indexOverride?: number) => {
      if (!track.youtubeVideoId) return false;

      const wasUninitialized = !youtubePlayerRef.current;
      youtubeFallbackIdsRef.current = [...(track.youtubeFallbackIds ?? [])];

      const ready = await initializeYouTubePlayer(track.youtubeVideoId);
      if (!ready || !youtubePlayerRef.current) {
        return false;
      }

      try {
        pauseAllOtherEngines('youtube');
        if (!wasUninitialized) {
          youtubePlayerRef.current.loadVideoById(track.youtubeVideoId);
        }
        youtubePlayerRef.current.setPlaybackRate?.(1);
        youtubePlayerRef.current.playVideo();

        updatePlayerState((prev) => {
          const queueIndex = prev.queue.findIndex(
            (item) => (item.youtubeVideoId ?? item.id) === track.youtubeVideoId || item.id === track.id
          );

          return {
            ...prev,
            currentTrack: track,
            isPlaying: true,
            currentTime: 0,
            duration: track.duration || prev.duration,
            currentIndex: indexOverride ?? (queueIndex >= 0 ? queueIndex : prev.currentIndex),
            playbackMode: 'youtube',
          };
        });

        pushScrobble(track);
        return true;
      } catch (error) {
        console.error('YouTube playback failed:', error);
        return false;
      }
    },
    [initializeYouTubePlayer, pauseAllOtherEngines, pushScrobble, updatePlayerState]
  );

  const normalizeAudioSource = (source?: string, fallback?: string): string | undefined => {
    if (!source) return fallback;

    if (source.startsWith('http://localhost:4000')) {
      return fallback ?? source.replace(/^http:\/\/localhost:4000/, API_BASE);
    }

    if (source.startsWith('http://') && source.includes('/api/audio')) {
      return source.replace(/^http:\/\//, 'https://');
    }

    return source;
  };

  const startAudioTrack = useCallback(
    (track: Track, indexOverride?: number) => {
      const audio = audioRef.current;
      // Prefer direct preview_url if audioUrl points to a local proxy that might not be running
      const rawSource = normalizeAudioSource(track.audioUrl, track.preview_url) ?? track.preview_url;
      const source =
        rawSource?.includes('localhost:4000/api/audio') && track.preview_url
          ? track.preview_url
          : rawSource;

      if (!source) {
        showToast('No playable audio found — connect Spotify Premium or paste a YouTube link in Now Playing');
        updatePlayerState((prev) => {
          const queueIndex = prev.queue.findIndex((item) => item.id === track.id);
          return {
            ...prev,
            currentTrack: track,
            isPlaying: false,
            currentTime: 0,
            duration: track.duration,
            currentIndex: indexOverride ?? (queueIndex >= 0 ? queueIndex : prev.currentIndex),
            playbackMode: null,
          };
        });
        return false;
      }

      pauseAllOtherEngines('audio');

      audio.pause();
      audio.src = '';
      audio.currentTime = 0;
      audio.playbackRate = 1;
      audio.preload = 'auto';
      audio.src = source;
      audio.load();
      audio.play().catch((error) => {
        console.error('Play error:', error);
        if (track.preview_url && source !== track.preview_url) {
          audio.src = track.preview_url;
          audio.load();
          audio.play().catch(() => showToast('Playback blocked by browser — tap Play again'));
        } else {
          showToast('Playback failed — try connecting Spotify Premium or pasting a YouTube link');
        }
      });
      pushScrobble(track);

      updatePlayerState((prev) => {
        const queueIndex = prev.queue.findIndex((item) => item.id === track.id);
        return {
          ...prev,
          currentTrack: track,
          isPlaying: true,
          currentTime: 0,
          duration: track.duration,
          currentIndex: indexOverride ?? (queueIndex >= 0 ? queueIndex : prev.currentIndex),
          playbackMode: 'audio',
        };
      });

      return true;
    },
    [pauseAllOtherEngines, pushScrobble, showToast, updatePlayerState]
  );

  const startTrack = useCallback(
    (track: Track, indexOverride?: number) => {
      updatePlayerState((prev) => {
        const queueIndex = prev.queue.findIndex((item) => item.id === track.id);
        return {
          ...prev,
          currentTrack: track,
          currentTime: 0,
          duration: track.duration || prev.duration,
          currentIndex: indexOverride ?? (queueIndex >= 0 ? queueIndex : prev.currentIndex),
        };
      });

      void (async () => {
        // 1. If track is already a direct ad-free full-length audio stream (Audius/Jamendo), play immediately
        if (track.playbackType === 'full_audio' && track.audioUrl) {
          startAudioTrack(track, indexOverride);
          return;
        }

        // 2. Try Spotify Web Playback SDK if user optionally connected Spotify Premium
        if (track.spotifyUri && spotifyDeviceIdRef.current) {
          const startedSpotify = await startSpotifyTrack(track, indexOverride);
          if (startedSpotify) return;
        }

        // 3. Resolve ad-free full audio (Audius -> Jamendo -> YouTube) via backend
        const playableTrack = await resolveTrackForPlayback(track);
        if (playableTrack.playbackType === 'full_audio' && playableTrack.audioUrl) {
          startAudioTrack(playableTrack, indexOverride);
          return;
        }
        if (playableTrack.youtubeVideoId) {
          const started = await startYouTubeTrack(playableTrack, indexOverride);
          if (started) return;
        }

        // 4. Fallback to HTML5 audio preview
        startAudioTrack(playableTrack, indexOverride);
      })();
    },
    [resolveTrackForPlayback, startAudioTrack, startSpotifyTrack, startYouTubeTrack, updatePlayerState]
  );

  const advancePlayback = useCallback(
    (isManualSkip: boolean) => {
      const state = playerStateRef.current;

      // 1. Repeat-one on natural track end
      if (!isManualSkip && state.repeatMode === 'one' && state.currentTrack) {
        if (state.playbackMode === 'spotify' && spotifyPlayerRef.current) {
          void spotifyPlayerRef.current.seek(0).then(() => spotifyPlayerRef.current?.resume());
        } else if (state.playbackMode === 'youtube' && youtubePlayerRef.current) {
          youtubePlayerRef.current.seekTo(0, true);
          youtubePlayerRef.current.playVideo();
        } else {
          audioRef.current.currentTime = 0;
          audioRef.current.play().catch((error) => console.error('Replay error:', error));
        }
        return;
      }

      // 2. Spotify two-tier queue: always drain manual userQueue first!
      if (state.userQueue.length > 0) {
        const [nextUserTrack, ...restUserQueue] = state.userQueue;
        updatePlayerState((prev) => ({
          ...prev,
          userQueue: restUserQueue,
        }));
        startTrackRef.current(nextUserTrack, state.currentIndex);
        return;
      }

      // 3. Advance in context queue
      const nextIndex = state.currentIndex + 1;
      if (nextIndex < state.queue.length) {
        startTrackRef.current(state.queue[nextIndex], nextIndex);
        return;
      }

      // 4. Loop if Repeat All or manual skip with a non-empty queue
      if ((state.repeatMode === 'all' || isManualSkip) && state.queue.length > 0) {
        startTrackRef.current(state.queue[0], 0);
        return;
      }

      // 5. Infinite Spotify-style Autoplay Radio when queue ends
      if (preferences.autoPlay && state.currentTrack) {
        const seed = state.currentTrack;
        void buildSmartQueue({
          focusedTrack: seed,
          recentScrobbles,
          likedTracks,
          excludedTrackIds: state.queue.map((t) => t.id),
        }).then((radioTracks) => {
          const upcoming = radioTracks.slice(1);
          if (upcoming.length === 0) {
            updatePlayerState((prev) => ({ ...prev, isPlaying: false, currentTime: 0 }));
            return;
          }
          const nextQueue = [...state.queue, ...upcoming];
          unshuffledQueueRef.current = nextQueue;
          const nextIdx = state.queue.length;
          updatePlayerState((prev) => ({
            ...prev,
            queue: nextQueue,
            queueSource: `${seed.title} Radio`,
          }));
          startTrackRef.current(upcoming[0], nextIdx);
        });
        return;
      }

      updatePlayerState((prev) => ({
        ...prev,
        isPlaying: false,
        currentTime: 0,
      }));
    },
    [likedTracks, preferences.autoPlay, recentScrobbles, updatePlayerState]
  );

  const handleTrackEnded = useCallback(() => {
    advancePlayback(false);
  }, [advancePlayback]);

  useEffect(() => {
    startTrackRef.current = startTrack;
  }, [startTrack]);

  useEffect(() => {
    startAudioTrackRef.current = startAudioTrack;
  }, [startAudioTrack]);

  useEffect(() => {
    handleTrackEndedRef.current = handleTrackEnded;
  }, [handleTrackEnded]);

  useEffect(() => {
    const audio = audioRef.current;

    const handleTimeUpdate = () => {
      updatePlayerState((prev) => ({
        ...prev,
        currentTime: audio.currentTime,
      }));
    };

    const handleLoadedMetadata = () => {
      const actualDuration = Number.isFinite(audio.duration) ? audio.duration : 0;
      updatePlayerState((prev) => ({
        ...prev,
        duration: actualDuration || prev.currentTrack?.duration || 0,
      }));
    };

    const handleEnded = () => handleTrackEndedRef.current();
    const handlePlay = () => updatePlayerState((prev) => ({ ...prev, isPlaying: true, playbackMode: 'audio' }));
    const handlePause = () => updatePlayerState((prev) => ({ ...prev, isPlaying: false }));
    const handleError = () => updatePlayerState((prev) => ({ ...prev, isPlaying: false }));

    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('durationchange', handleLoadedMetadata);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('durationchange', handleLoadedMetadata);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
    };
  }, [updatePlayerState]);

  useEffect(() => {
    const effectiveVolume = playerState.isMuted ? 0 : playerState.volume;
    audioRef.current.volume = effectiveVolume / 100;
    youtubePlayerRef.current?.setVolume(effectiveVolume);
    void spotifyPlayerRef.current?.setVolume(effectiveVolume / 100).catch(() => undefined);
  }, [playerState.volume, playerState.isMuted]);

  // Fallback playlist loader when not signed in via Supabase Auth
  useEffect(() => {
    if (supabaseUserId) return;
    const loadPlaylists = async () => {
      if (!user?.id) {
        setPlaylists([]);
        return;
      }
      const localSaved = loadJson<Playlist[]>(LOCAL_PLAYLISTS_STORAGE_KEY, []);
      try {
        const { playlists: fromApi } = await api.getPlaylists(user.id);
        setPlaylists(fromApi.length > 0 ? fromApi : localSaved);
      } catch {
        setPlaylists(localSaved);
      }
    };

    void loadPlaylists();
  }, [user?.id, supabaseUserId]);

  useEffect(() => {
    return () => {
      stopYouTubeProgressTimer();
      if (spotifyProgressTimerRef.current) {
        window.clearInterval(spotifyProgressTimerRef.current);
      }
      spotifyPlayerRef.current?.disconnect();
      youtubePlayerRef.current?.destroy();
      youtubePlayerRef.current = null;
      if (toastTimeoutRef.current) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, [stopYouTubeProgressTimer]);

  const playTrack = useCallback((track: Track) => startTrack(track), [startTrack]);

  const pauseTrack = useCallback(() => {
    if (playerStateRef.current.playbackMode === 'spotify' && spotifyPlayerRef.current) {
      void spotifyPlayerRef.current.pause();
      return;
    }
    if (playerStateRef.current.playbackMode === 'youtube' && youtubePlayerRef.current) {
      youtubePlayerRef.current.pauseVideo();
      return;
    }
    audioRef.current.pause();
  }, []);

  const resumeTrack = useCallback(() => {
    if (playerStateRef.current.playbackMode === 'spotify' && spotifyPlayerRef.current) {
      void spotifyPlayerRef.current.resume();
      return;
    }
    if (playerStateRef.current.playbackMode === 'youtube' && youtubePlayerRef.current) {
      youtubePlayerRef.current.playVideo();
      return;
    }
    if (playerStateRef.current.currentTrack) {
      audioRef.current.play().catch((error) => console.error('Play error:', error));
    }
  }, []);

  const togglePlayPause = useCallback(() => {
    if (!playerStateRef.current.currentTrack) return;
    if (playerStateRef.current.isPlaying) {
      pauseTrack();
    } else {
      resumeTrack();
    }
  }, [pauseTrack, resumeTrack]);

  const nextTrack = useCallback(() => {
    advancePlayback(true);
  }, [advancePlayback]);

  const previousTrack = useCallback(() => {
    const { queue, currentIndex, currentTime, playbackMode } = playerStateRef.current;
    if (currentTime > 3) {
      if (playbackMode === 'spotify' && spotifyPlayerRef.current) {
        void spotifyPlayerRef.current.seek(0);
      } else if (playbackMode === 'youtube' && youtubePlayerRef.current) {
        youtubePlayerRef.current.seekTo(0, true);
      } else {
        audioRef.current.currentTime = 0;
      }
      updatePlayerState((prev) => ({ ...prev, currentTime: 0 }));
      return;
    }

    if (queue.length === 0) return;
    const previousIndex = currentIndex === 0 ? queue.length - 1 : currentIndex - 1;
    startTrack(queue[previousIndex], previousIndex);
  }, [startTrack, updatePlayerState]);

  const setVolume = useCallback(
    (volume: number) => {
      const clamped = Math.max(0, Math.min(100, volume));
      if (clamped > 0) lastVolumeRef.current = clamped;
      updatePlayerState((prev) => ({
        ...prev,
        volume: clamped,
        isMuted: clamped === 0,
      }));
    },
    [updatePlayerState]
  );

  const toggleMute = useCallback(() => {
    updatePlayerState((prev) => {
      if (prev.isMuted || prev.volume === 0) {
        const restored = lastVolumeRef.current > 0 ? lastVolumeRef.current : 70;
        return { ...prev, isMuted: false, volume: restored };
      }
      lastVolumeRef.current = prev.volume;
      return { ...prev, isMuted: true };
    });
  }, [updatePlayerState]);

  const setCurrentTime = useCallback(
    (time: number) => {
      const clamped = Math.max(0, time);
      if (playerStateRef.current.playbackMode === 'spotify' && spotifyPlayerRef.current) {
        void spotifyPlayerRef.current.seek(Math.floor(clamped * 1000));
        updatePlayerState((prev) => ({ ...prev, currentTime: clamped }));
        return;
      }
      if (playerStateRef.current.playbackMode === 'youtube' && youtubePlayerRef.current) {
        youtubePlayerRef.current.seekTo(clamped, true);
        updatePlayerState((prev) => ({ ...prev, currentTime: clamped }));
        return;
      }

      audioRef.current.currentTime = clamped;
      updatePlayerState((prev) => ({ ...prev, currentTime: clamped }));
    },
    [updatePlayerState]
  );

  const setQueue = useCallback(
    (tracks: Track[], startIndex = 0, sourceLabel = 'Up Next') => {
      unshuffledQueueRef.current = tracks;
      const safeStart = Math.max(0, Math.min(startIndex, Math.max(0, tracks.length - 1)));

      updatePlayerState((prev) => {
        if (prev.isShuffled && tracks.length > 1) {
          const current = tracks[safeStart];
          const rest = fisherYatesShuffle(tracks.filter((_, idx) => idx !== safeStart));
          return {
            ...prev,
            queue: current ? [current, ...rest] : rest,
            queueSource: sourceLabel,
            currentIndex: 0,
          };
        }

        return {
          ...prev,
          queue: tracks,
          queueSource: sourceLabel,
          currentIndex: safeStart,
        };
      });
    },
    [updatePlayerState]
  );

  const addToQueue = useCallback(
    (track: Track) => {
      updatePlayerState((prev) => ({ ...prev, userQueue: [...prev.userQueue, track] }));
      showToast(`Added "${track.title}" to queue`);
    },
    [showToast, updatePlayerState]
  );

  const playNext = useCallback(
    (track: Track) => {
      updatePlayerState((prev) => ({
        ...prev,
        userQueue: [track, ...prev.userQueue],
      }));
      showToast(`"${track.title}" will play next`);
    },
    [showToast, updatePlayerState]
  );

  const removeFromUserQueue = useCallback(
    (index: number) => {
      updatePlayerState((prev) => ({
        ...prev,
        userQueue: prev.userQueue.filter((_, idx) => idx !== index),
      }));
    },
    [updatePlayerState]
  );

  const reorderUserQueue = useCallback(
    (fromIndex: number, toIndex: number) => {
      updatePlayerState((prev) => {
        if (
          fromIndex === toIndex ||
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= prev.userQueue.length ||
          toIndex >= prev.userQueue.length
        ) {
          return prev;
        }
        const next = [...prev.userQueue];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(toIndex, 0, moved);
        return { ...prev, userQueue: next };
      });
    },
    [updatePlayerState]
  );

  const playFromUserQueue = useCallback(
    (index: number) => {
      const state = playerStateRef.current;
      const track = state.userQueue[index];
      if (!track) return;
      const remaining = state.userQueue.slice(index + 1);
      updatePlayerState((prev) => ({ ...prev, userQueue: remaining }));
      startTrack(track, state.currentIndex);
    },
    [startTrack, updatePlayerState]
  );

  const clearUserQueue = useCallback(() => {
    updatePlayerState((prev) => ({ ...prev, userQueue: [] }));
    showToast('Cleared queue');
  }, [showToast, updatePlayerState]);

  const removeFromQueue = useCallback(
    (index: number) => {
      updatePlayerState((prev) => {
        if (index < 0 || index >= prev.queue.length) return prev;
        const nextQueue = prev.queue.filter((_, idx) => idx !== index);
        const nextCurrentIndex =
          index < prev.currentIndex ? Math.max(0, prev.currentIndex - 1) : prev.currentIndex;
        return {
          ...prev,
          queue: nextQueue,
          currentIndex: Math.min(nextCurrentIndex, Math.max(0, nextQueue.length - 1)),
        };
      });
    },
    [updatePlayerState]
  );

  const playFromQueue = useCallback(
    (index: number) => {
      const track = playerStateRef.current.queue[index];
      if (!track) return;
      startTrack(track, index);
    },
    [startTrack]
  );

  const clearUpcomingQueue = useCallback(() => {
    updatePlayerState((prev) => ({
      ...prev,
      userQueue: [],
      queue: prev.queue.slice(0, prev.currentIndex + 1),
    }));
    showToast('Cleared upcoming tracks');
  }, [showToast, updatePlayerState]);

  const startTrackRadio = useCallback(
    async (track: Track) => {
      showToast(`Starting ${track.title} Radio...`);
      const radioQueue = await buildSmartQueue({
        focusedTrack: track,
        recentScrobbles,
        likedTracks,
        excludedTrackIds: [],
      });
      setQueue(radioQueue, 0, `${track.title} Radio`);
      startTrack(track, 0);
    },
    [likedTracks, recentScrobbles, setQueue, showToast, startTrack]
  );

  const toggleShuffle = useCallback(() => {
    updatePlayerState((prev) => {
      const nextShuffle = !prev.isShuffled;
      showToast(nextShuffle ? 'Shuffle on' : 'Shuffle off');

      if (prev.queue.length <= 1) {
        return { ...prev, isShuffled: nextShuffle };
      }

      if (nextShuffle) {
        if (unshuffledQueueRef.current.length === 0) {
          unshuffledQueueRef.current = prev.queue;
        }
        const current = prev.queue[prev.currentIndex];
        const others = fisherYatesShuffle(prev.queue.filter((_, idx) => idx !== prev.currentIndex));
        return {
          ...prev,
          isShuffled: true,
          queue: current ? [current, ...others] : others,
          currentIndex: 0,
        };
      }

      // Restore original order keeping the currently playing track selected
      const restored = unshuffledQueueRef.current.length > 0 ? unshuffledQueueRef.current : prev.queue;
      const currentId = prev.currentTrack?.id;
      const restoredIdx = currentId ? restored.findIndex((t) => t.id === currentId) : 0;
      return {
        ...prev,
        isShuffled: false,
        queue: restored,
        currentIndex: restoredIdx >= 0 ? restoredIdx : 0,
      };
    });
  }, [showToast, updatePlayerState]);

  const cycleRepeatMode = useCallback(() => {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    updatePlayerState((prev) => {
      const nextMode = order[(order.indexOf(prev.repeatMode) + 1) % order.length];
      const labels: Record<RepeatMode, string> = {
        off: 'Repeat off',
        all: 'Repeat all',
        one: 'Repeat one',
      };
      showToast(labels[nextMode]);
      return { ...prev, repeatMode: nextMode };
    });
  }, [showToast, updatePlayerState]);

  const toggleRightPanel = useCallback(
    (tab?: RightPanelTab) => {
      if (tab) {
        if (isRightPanelOpen && rightPanelTab === tab) {
          setRightPanelOpen(false);
        } else {
          setRightPanelTab(tab);
          setRightPanelOpen(true);
        }
        return;
      }
      setRightPanelOpen((prev) => !prev);
    },
    [isRightPanelOpen, rightPanelTab]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isTyping) return;

      if (event.code === 'Space') {
        event.preventDefault();
        togglePlayPause();
      } else if (event.key.toLowerCase() === 'm') {
        toggleMute();
      } else if (event.key === 'ArrowRight' && event.shiftKey) {
        nextTrack();
      } else if (event.key === 'ArrowLeft' && event.shiftKey) {
        previousTrack();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nextTrack, previousTrack, toggleMute, togglePlayPause]);

  const persistLocalPlaylists = (next: Playlist[]) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCAL_PLAYLISTS_STORAGE_KEY, JSON.stringify(next));
    }
  };

  // Playlist CRUD (Supabase Cloud -> Express API -> localStorage fallback so Save never fails)
  const createPlaylist = async (
    name: string,
    description?: string,
    imageUrl?: string,
    initialTracks: Track[] = []
  ) => {
    if (!user?.id) throw new Error('Must be logged in to create playlists');

    if (supabaseUserId) {
      const created = await supabaseDb.createPlaylist(supabaseUserId, { name, description, imageUrl });
      if (!created) throw new Error('Failed to create playlist');
      if (initialTracks.length > 0) {
        await supabaseDb.addTracksToPlaylist(supabaseUserId, created.id, initialTracks);
        created.tracks = initialTracks;
      }
      setPlaylists((prev) => [created, ...prev]);
      showToast(`Saved "${created.name}"`);
      return created;
    }

    try {
      const { playlist } = await api.createPlaylist({ name, description, imageUrl, userId: user.id });
      let finalPlaylist = playlist;
      for (const track of initialTracks) {
        const res = await api.addTrackToPlaylist(playlist.id, track, user.id);
        finalPlaylist = res.playlist;
      }
      setPlaylists((prev) => {
        const next = [finalPlaylist, ...prev];
        persistLocalPlaylists(next);
        return next;
      });
      showToast(`Saved "${finalPlaylist.name}"`);
      return finalPlaylist;
    } catch {
      const localCreated: Playlist = {
        id: `local-${Date.now()}`,
        name,
        description: description || '',
        imageUrl: imageUrl || '',
        tracks: initialTracks,
        ownerId: user.id,
        createdAt: new Date().toISOString(),
      };
      setPlaylists((prev) => {
        const next = [localCreated, ...prev];
        persistLocalPlaylists(next);
        return next;
      });
      showToast(`Saved "${localCreated.name}"`);
      return localCreated;
    }
  };

  const updatePlaylist = async (
    id: string,
    updates: Partial<Pick<Playlist, 'name' | 'description' | 'imageUrl'>>
  ) => {
    if (!user?.id) throw new Error('Must be logged in to update playlists');

    if (supabaseUserId) {
      await supabaseDb.updatePlaylist(supabaseUserId, id, updates);
      setPlaylists((prev) => prev.map((item) => (item.id === id ? { ...item, ...updates } : item)));
      showToast('Playlist updated');
      return;
    }

    try {
      const { playlist } = await api.updatePlaylist(id, updates, user.id);
      setPlaylists((prev) => {
        const next = prev.map((item) => (item.id === id ? playlist : item));
        persistLocalPlaylists(next);
        return next;
      });
    } catch {
      setPlaylists((prev) => {
        const next = prev.map((item) => (item.id === id ? { ...item, ...updates } : item));
        persistLocalPlaylists(next);
        return next;
      });
    }
    showToast('Playlist updated');
  };

  const deletePlaylist = async (id: string) => {
    if (!user?.id) throw new Error('Must be logged in to delete playlists');

    if (supabaseUserId) {
      await supabaseDb.deletePlaylist(supabaseUserId, id);
      setPlaylists((prev) => prev.filter((item) => item.id !== id));
      showToast('Playlist deleted');
      return;
    }

    try {
      await api.deletePlaylist(id, user.id);
    } catch {
      // ignore if offline
    }
    setPlaylists((prev) => {
      const next = prev.filter((item) => item.id !== id);
      persistLocalPlaylists(next);
      return next;
    });
    showToast('Playlist deleted');
  };

  const addTrackToPlaylist = async (playlistId: string, track: Track) => {
    if (!user?.id) throw new Error('Must be logged in to add tracks');

    if (supabaseUserId) {
      const target = playlists.find((p) => p.id === playlistId);
      const nextPosition = target?.tracks.length ?? 0;
      await supabaseDb.addTrackToPlaylist(supabaseUserId, playlistId, track, nextPosition);
      setPlaylists((prev) =>
        prev.map((item) =>
          item.id === playlistId && !item.tracks.some((t) => t.id === track.id)
            ? { ...item, tracks: [...item.tracks, track] }
            : item
        )
      );
      showToast(`Saved to "${target?.name ?? 'playlist'}"`);
      return;
    }

    try {
      const { playlist } = await api.addTrackToPlaylist(playlistId, track, user.id);
      setPlaylists((prev) => {
        const next = prev.map((item) => (item.id === playlistId ? playlist : item));
        persistLocalPlaylists(next);
        return next;
      });
      showToast(`Saved to "${playlist.name}"`);
    } catch {
      const target = playlists.find((p) => p.id === playlistId);
      setPlaylists((prev) => {
        const next = prev.map((item) =>
          item.id === playlistId && !item.tracks.some((t) => t.id === track.id)
            ? { ...item, tracks: [...item.tracks, track] }
            : item
        );
        persistLocalPlaylists(next);
        return next;
      });
      showToast(`Saved to "${target?.name ?? 'playlist'}"`);
    }
  };

  const removeTrackFromPlaylist = async (playlistId: string, trackId: string) => {
    if (!user?.id) throw new Error('Must be logged in to remove tracks');

    if (supabaseUserId) {
      await supabaseDb.removeTrackFromPlaylist(supabaseUserId, playlistId, trackId);
      setPlaylists((prev) =>
        prev.map((item) =>
          item.id === playlistId
            ? { ...item, tracks: item.tracks.filter((t) => t.id !== trackId) }
            : item
        )
      );
      showToast('Removed from playlist');
      return;
    }

    try {
      const { playlist } = await api.removeTrackFromPlaylist(playlistId, trackId, user.id);
      setPlaylists((prev) => {
        const next = prev.map((item) => (item.id === playlistId ? playlist : item));
        persistLocalPlaylists(next);
        return next;
      });
    } catch {
      setPlaylists((prev) => {
        const next = prev.map((item) =>
          item.id === playlistId
            ? { ...item, tracks: item.tracks.filter((t) => t.id !== trackId) }
            : item
        );
        persistLocalPlaylists(next);
        return next;
      });
    }
    showToast('Removed from playlist');
  };

  const saveManualYouTubeSource = async (track: Track, youtubeUrl: string) => {
    const response = await api.saveManualYouTubeSource(track, youtubeUrl);
    const mergedTrack: Track = {
      ...track,
      ...response.track,
      id: track.id,
      imageUrl: track.imageUrl || response.track.imageUrl,
      album: response.track.album || track.album,
      duration: response.track.duration || track.duration,
    };
    cacheResolvedTrack(mergedTrack);
    return mergedTrack;
  };

  const isTrackLiked = (trackId: string) => likedTracks.some((track) => track.id === trackId);

  const toggleLikeTrack = (track: Track) => {
    setLikedTracks((prev) => {
      const isLiked = prev.some((item) => item.id === track.id);
      const next = isLiked ? prev.filter((item) => item.id !== track.id) : [track, ...prev];

      if (typeof window !== 'undefined') {
        localStorage.setItem(LIKED_TRACKS_STORAGE_KEY, JSON.stringify(next));
      }

      if (supabaseUserId) {
        if (isLiked) {
          void supabaseDb.unlikeTrack(supabaseUserId, track.id);
        } else {
          void supabaseDb.likeTrack(supabaseUserId, track);
        }
      }

      showToast(isLiked ? 'Removed from Liked Songs' : 'Added to Liked Songs');
      return next;
    });
  };

  const value: MusicContextType = {
    playerState,
    playTrack,
    pauseTrack,
    resumeTrack,
    togglePlayPause,
    nextTrack,
    previousTrack,
    setVolume,
    toggleMute,
    setCurrentTime,
    setQueue,
    addToQueue,
    playNext,
    removeFromQueue,
    removeFromUserQueue,
    reorderUserQueue,
    playFromQueue,
    playFromUserQueue,
    clearUserQueue,
    clearUpcomingQueue,
    startTrackRadio,
    toggleShuffle,
    cycleRepeatMode,
    recentScrobbles,
    registerYouTubeHost,
    rightPanelTab,
    setRightPanelTab,
    isRightPanelOpen,
    setRightPanelOpen,
    toggleRightPanel,
    isExpandedPlayerOpen,
    setExpandedPlayerOpen,
    toastMessage,
    showToast,
    preferences,
    updatePreferences,
    supabaseUserId,
    isSupabaseReady: isSupabaseConfigured,
    spotifyProfile,
    spotifyDeviceId,
    isSpotifyConnected: Boolean(spotifyProfile),
    connectSpotify,
    disconnectSpotify,
    refreshSpotifyConnection,
    signOutAll,
    playlists,
    createPlaylist,
    updatePlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    saveManualYouTubeSource,
    user,
    setUser,
    isAuthenticated: !!user,
    likedTracks,
    isTrackLiked,
    toggleLikeTrack,
  };

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useMusic = () => {
  const context = useContext(MusicContext);
  if (!context) {
    throw new Error('useMusic must be used within MusicProvider');
  }
  return context;
};
