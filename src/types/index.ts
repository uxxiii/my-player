export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
  imageUrl: string;
  audioUrl?: string;
  preview_url?: string;
  youtubeVideoId?: string;
  youtubeFallbackIds?: string[];
  spotifyUri?: string;
  playbackType?: 'preview' | 'youtube' | 'full_audio' | 'spotify';
  sourceLabel?: string;
}

export interface ScrobbleEntry {
  id: string;
  playedAt: string;
  track: Track;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  tracks: Track[];
  imageUrl?: string;
  ownerId?: string;
  createdAt: Date | string;
}

export interface User {
  id: string;
  username: string;
  email: string;
  profileImage?: string;
  playlists: Playlist[];
  likedTracks: Track[];
  provider?: 'google' | 'spotify' | 'guest' | 'local';
}

export type RepeatMode = 'off' | 'all' | 'one';
export type RightPanelTab = 'now' | 'queue' | 'lyrics';

export interface UserPreferences {
  ambientGlow: boolean;
  autoPlay: boolean;
  notifications: boolean;
}

export interface PlayerState {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  queue: Track[];
  userQueue: Track[];
  queueSource: string;
  currentIndex: number;
  playbackMode: 'audio' | 'youtube' | 'spotify' | null;
  isShuffled: boolean;
  repeatMode: RepeatMode;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  token?: string;
}
