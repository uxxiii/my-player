import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Playlist, ScrobbleEntry, Track, UserPreferences } from '../types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const supabaseDb = {
  async upsertProfile(userId: string, data: { username: string; email?: string; avatar_url?: string; preferences?: UserPreferences }) {
    if (!supabase) return;
    await supabase.from('profiles').upsert(
      {
        id: userId,
        username: data.username,
        email: data.email ?? null,
        avatar_url: data.avatar_url ?? null,
        ...(data.preferences ? { preferences: data.preferences } : {}),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );
  },

  async fetchProfile(userId: string) {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, email, avatar_url, preferences')
      .eq('id', userId)
      .maybeSingle();
    if (error) return null;
    return data;
  },

  async fetchPlaylists(userId: string): Promise<Playlist[]> {
    if (!supabase) return [];
    const { data: rows, error } = await supabase
      .from('playlists')
      .select('id, name, description, image_url, user_id, created_at, playlist_tracks(track_data, position)')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error || !rows) return [];

    return rows.map((row) => {
      const joinedTracks = Array.isArray(row.playlist_tracks) ? row.playlist_tracks : [];
      const sortedTracks = [...joinedTracks]
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((item) => item.track_data as Track);

      return {
        id: row.id as string,
        name: row.name as string,
        description: (row.description as string) || '',
        imageUrl: (row.image_url as string) || '',
        ownerId: row.user_id as string,
        createdAt: row.created_at as string,
        tracks: sortedTracks,
      };
    });
  },

  async createPlaylist(userId: string, payload: { name: string; description?: string; imageUrl?: string }): Promise<Playlist | null> {
    if (!supabase) return null;
    const { data, error } = await supabase
      .from('playlists')
      .insert({
        user_id: userId,
        name: payload.name,
        description: payload.description ?? '',
        image_url: payload.imageUrl ?? '',
      })
      .select('id, name, description, image_url, user_id, created_at')
      .single();

    if (error || !data) throw new Error(error?.message || 'Failed to create playlist');

    return {
      id: data.id,
      name: data.name,
      description: data.description,
      imageUrl: data.image_url,
      ownerId: data.user_id,
      createdAt: data.created_at,
      tracks: [],
    };
  },

  async updatePlaylist(userId: string, playlistId: string, updates: Partial<Pick<Playlist, 'name' | 'description' | 'imageUrl'>>) {
    if (!supabase) return null;
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (updates.name !== undefined) patch.name = updates.name;
    if (updates.description !== undefined) patch.description = updates.description;
    if (updates.imageUrl !== undefined) patch.image_url = updates.imageUrl;

    const { error } = await supabase
      .from('playlists')
      .update(patch)
      .eq('id', playlistId)
      .eq('user_id', userId);
    if (error) throw error;
    return true;
  },

  async deletePlaylist(userId: string, playlistId: string) {
    if (!supabase) return;
    const { error } = await supabase
      .from('playlists')
      .delete()
      .eq('id', playlistId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async addTrackToPlaylist(userId: string, playlistId: string, track: Track, position: number) {
    if (!supabase) return;
    const { error } = await supabase.from('playlist_tracks').upsert(
      {
        playlist_id: playlistId,
        user_id: userId,
        track_id: track.id,
        position,
        track_data: track,
      },
      { onConflict: 'playlist_id,track_id' }
    );
    if (error) throw error;
  },

  async addTracksToPlaylist(userId: string, playlistId: string, tracks: Track[]) {
    if (!supabase || tracks.length === 0) return;

    // Deduplicate by track.id so Postgres ON CONFLICT DO UPDATE never hits the same row twice in one batch
    const seen = new Set<string>();
    const uniqueTracks = tracks.filter((track) => {
      if (!track?.id || seen.has(track.id)) return false;
      seen.add(track.id);
      return true;
    });

    const chunkSize = 100;
    for (let i = 0; i < uniqueTracks.length; i += chunkSize) {
      const chunk = uniqueTracks.slice(i, i + chunkSize).map((track, idx) => ({
        playlist_id: playlistId,
        user_id: userId,
        track_id: track.id,
        position: i + idx,
        track_data: track,
      }));
      const { error } = await supabase
        .from('playlist_tracks')
        .upsert(chunk, { onConflict: 'playlist_id,track_id' });
      if (error) throw new Error(error.message || 'Failed to save playlist tracks');
    }
  },

  async removeTrackFromPlaylist(userId: string, playlistId: string, trackId: string) {
    if (!supabase) return;
    const { error } = await supabase
      .from('playlist_tracks')
      .delete()
      .eq('playlist_id', playlistId)
      .eq('track_id', trackId)
      .eq('user_id', userId);
    if (error) throw error;
  },

  async fetchLikedTracks(userId: string): Promise<Track[]> {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('liked_tracks')
      .select('track_data')
      .eq('user_id', userId)
      .order('liked_at', { ascending: false });

    if (error || !data) return [];
    return data.map((row) => row.track_data as Track);
  },

  async likeTrack(userId: string, track: Track) {
    if (!supabase) return;
    await supabase.from('liked_tracks').upsert(
      {
        user_id: userId,
        track_id: track.id,
        track_data: track,
        liked_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,track_id' }
    );
  },

  async unlikeTrack(userId: string, trackId: string) {
    if (!supabase) return;
    await supabase
      .from('liked_tracks')
      .delete()
      .eq('user_id', userId)
      .eq('track_id', trackId);
  },

  async fetchScrobbles(userId: string): Promise<ScrobbleEntry[]> {
    if (!supabase) return [];
    const { data, error } = await supabase
      .from('scrobbles')
      .select('id, played_at, track_data')
      .eq('user_id', userId)
      .order('played_at', { ascending: false })
      .limit(20);

    if (error || !data) return [];
    return data.map((row) => ({
      id: row.id as string,
      playedAt: row.played_at as string,
      track: row.track_data as Track,
    }));
  },

  async addScrobble(userId: string, track: Track) {
    if (!supabase) return;
    await supabase.from('scrobbles').insert({
      user_id: userId,
      track_id: track.id,
      track_data: track,
      played_at: new Date().toISOString(),
    });
  },
};
