import React, { useState } from 'react';
import { Download, Link2, Loader2, Lock, Music2, Plus, Upload, X } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { api } from '../lib/api';
import { spotifyApi } from '../lib/spotify';
import type { Playlist, Track } from '../types';
import { TrackSearchPicker } from './TrackSearchPicker';

interface PlaylistComposerProps {
  isOpen: boolean;
  onClose: () => void;
}

const initialForm = {
  name: '',
  description: '',
  coverDataUrl: '',
};

const extractSpotifyPlaylistId = (input: string) => {
  const str = input.trim();
  const match =
    str.match(/playlist\/([a-zA-Z0-9]{22})/) ||
    str.match(/^spotify:playlist:([a-zA-Z0-9]{22})$/) ||
    str.match(/^([a-zA-Z0-9]{22})$/);
  return match?.[1] ?? null;
};

export const PlaylistComposer: React.FC<PlaylistComposerProps> = ({ isOpen, onClose }) => {
  const { createPlaylist, showToast, isSpotifyConnected, connectSpotify } = useMusic();
  const [form, setForm] = useState(initialForm);
  const [selectedTracks, setSelectedTracks] = useState<Track[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [mySpotifyPlaylists, setMySpotifyPlaylists] = useState<Playlist[]>([]);
  const [loadingMyPlaylists, setLoadingMyPlaylists] = useState(false);

  if (!isOpen) return null;

  const reset = () => {
    setForm(initialForm);
    setSelectedTracks([]);
    setSubmitting(false);
    setSpotifyUrl('');
    setImporting(false);
    setImportError('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleCoverUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, coverDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImportSpotify = async (overrideId?: string) => {
    const rawInput = overrideId ?? spotifyUrl.trim();
    if (!rawInput || importing) return;
    setImporting(true);
    setImportError('');
    try {
      const playlistId = extractSpotifyPlaylistId(rawInput);

      // If connected to Spotify (works on Free & Premium!), use OAuth API so private playlists work too
      if (isSpotifyConnected && playlistId) {
        const playlist = await spotifyApi.getPlaylistWithTracks(playlistId);
        setForm({
          name: playlist.name,
          description: playlist.description,
          coverDataUrl: playlist.imageUrl,
        });
        setSelectedTracks(playlist.tracks);
        setSpotifyUrl('');
        setMySpotifyPlaylists([]);
        showToast(`Loaded ${playlist.tracks.length} tracks from Spotify`);
        return;
      }

      const { playlist } = await api.importSpotifyPlaylist(rawInput);
      setForm({
        name: playlist.name,
        description: playlist.description,
        coverDataUrl: playlist.imageUrl,
      });
      setSelectedTracks(playlist.tracks);
      setSpotifyUrl('');
      showToast(`Loaded ${playlist.tracks.length} tracks from Spotify`);
    } catch (error) {
      setImportError(
        error instanceof Error
          ? error.message
          : 'Could not import playlist. For private playlists, connect your Spotify account below (Free accounts work too).'
      );
    } finally {
      setImporting(false);
    }
  };

  const handleLoadMySpotifyPlaylists = async () => {
    if (!isSpotifyConnected) {
      await connectSpotify();
      return;
    }
    setLoadingMyPlaylists(true);
    setImportError('');
    try {
      const list = await spotifyApi.getUserPlaylists(30);
      setMySpotifyPlaylists(list);
    } catch {
      setImportError('Failed to load your Spotify playlists.');
    } finally {
      setLoadingMyPlaylists(false);
    }
  };

  const handleCreatePlaylist = async () => {
    if (!form.name.trim() || submitting) return;
    setSubmitting(true);
    setImportError('');
    try {
      await createPlaylist(
        form.name.trim(),
        form.description.trim(),
        form.coverDataUrl || undefined,
        selectedTracks
      );
      handleClose();
    } catch (error) {
      console.error('Playlist creation failed:', error);
      const msg =
        error instanceof Error
          ? error.message
          : typeof (error as { message?: unknown })?.message === 'string'
            ? String((error as { message?: string }).message)
            : 'Failed to save playlist.';
      setImportError(msg);
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-[#181818] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#282828] px-6 py-4">
          <h2 className="font-display text-xl font-bold text-white">Create or import playlist</h2>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full p-1.5 text-[#A7A7A7] hover:bg-[#282828] hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        {/* Spotify Playlist Importer (Public URLs + Private via Spotify OAuth) */}
        <div className="border-b border-[#282828] bg-[#141414] px-6 py-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Link2 size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1ED760]" />
              <input
                type="text"
                value={spotifyUrl}
                onChange={(event) => setSpotifyUrl(event.target.value)}
                placeholder={
                  isSpotifyConnected
                    ? 'Paste any public or private Spotify playlist URL...'
                    : 'Paste any public Spotify playlist URL...'
                }
                className="w-full rounded-full bg-[#242424] py-2 pl-10 pr-4 text-xs text-white placeholder-[#8E8E8E] outline-none focus:ring-1 focus:ring-[#1ED760]"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleImportSpotify()}
              disabled={!spotifyUrl.trim() || importing}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1ED760] px-4 py-2 text-xs font-bold text-black hover:bg-[#3BE477] disabled:opacity-40"
            >
              {importing ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              <span>{importing ? 'Importing...' : 'Import URL'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLoadMySpotifyPlaylists()}
              disabled={loadingMyPlaylists}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/20 px-3.5 py-2 text-xs font-semibold text-white hover:border-white disabled:opacity-40"
              title="Import your private & public Spotify playlists (works with Free accounts too)"
            >
              {loadingMyPlaylists ? <Loader2 size={13} className="animate-spin" /> : <Lock size={13} />}
              <span>{isSpotifyConnected ? 'My Spotify Playlists' : 'Import Private'}</span>
            </button>
          </div>

          {mySpotifyPlaylists.length > 0 && (
            <div className="mt-3 max-h-40 space-y-1 overflow-y-auto rounded-xl bg-[#1C1C1C] p-2">
              {mySpotifyPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => void handleImportSpotify(pl.id)}
                  className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left hover:bg-white/[0.08]"
                >
                  {pl.imageUrl ? (
                    <img src={pl.imageUrl} alt={pl.name} className="h-9 w-9 rounded object-cover" />
                  ) : (
                    <div className="flex h-9 w-9 items-center justify-center rounded bg-[#282828] text-[#A7A7A7]">
                      <Music2 size={14} />
                    </div>
                  )}
                  <span className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
                    {pl.name}
                  </span>
                  <span className="rounded-full bg-[#1ED760]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#1ED760]">
                    Load
                  </span>
                </button>
              ))}
            </div>
          )}

          {importError && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-red-400">
              <span>{importError}</span>
              {!isSpotifyConnected && (
                <button
                  type="button"
                  onClick={() => void connectSpotify()}
                  className="font-bold text-[#1ED760] underline"
                >
                  Connect Spotify (Free works too)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-0 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="border-b border-[#282828] p-6 lg:border-b-0 lg:border-r">
            <div className="mb-4 overflow-hidden rounded-xl bg-[#282828]">
              {form.coverDataUrl ? (
                <img
                  src={form.coverDataUrl}
                  alt="Playlist cover"
                  className="aspect-square w-full object-cover"
                />
              ) : (
                <div className="flex aspect-square w-full items-center justify-center text-[#727272]">
                  <Music2 size={48} />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Playlist name"
                className="w-full rounded-md bg-[#242424] px-3.5 py-2.5 text-sm text-white placeholder-[#8E8E8E] outline-none focus:ring-1 focus:ring-white/30"
              />
              <textarea
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                placeholder="Add an optional description"
                rows={3}
                className="w-full rounded-md bg-[#242424] px-3.5 py-2.5 text-sm text-white placeholder-[#8E8E8E] outline-none focus:ring-1 focus:ring-white/30"
              />
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-[#3E3E3E] bg-[#242424] px-4 py-2.5 text-xs font-semibold text-[#B3B3B3] hover:border-white hover:text-white">
                <Upload size={14} />
                <span>{form.coverDataUrl ? 'Change cover' : 'Choose cover image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => handleCoverUpload(event.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div className="p-6">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-white">Songs</p>
              <span className="text-xs text-[#A7A7A7]">{selectedTracks.length} selected</span>
            </div>

            <TrackSearchPicker
              onTrackSelect={(track) =>
                setSelectedTracks((prev) => (prev.some((item) => item.id === track.id) ? prev : [...prev, track]))
              }
              selectedTrackIds={selectedTracks.map((track) => track.id)}
              placeholder="Search for songs or artists"
              resultsHeightClassName="max-h-48"
            />

            {selectedTracks.length > 0 && (
              <div className="mt-4 max-h-48 overflow-y-auto rounded-lg bg-[#121212] p-1">
                {selectedTracks.map((track, index) => (
                  <div
                    key={track.id}
                    className="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-white/[0.06]"
                  >
                    <span className="w-5 text-xs text-[#A7A7A7]">{index + 1}</span>
                    {track.imageUrl ? (
                      <img src={track.imageUrl} alt={track.title} className="h-9 w-9 rounded object-cover" />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded bg-[#282828] text-[#A7A7A7]">
                        <Music2 size={14} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">{track.title}</p>
                      <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTracks((prev) => prev.filter((item) => item.id !== track.id))
                      }
                      className="p-1 text-[#A7A7A7] hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-full px-5 py-2.5 text-xs font-bold text-[#B3B3B3] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCreatePlaylist()}
                disabled={!form.name.trim() || submitting}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1ED760] px-6 py-2.5 text-xs font-bold text-black hover:bg-[#3BE477] disabled:opacity-40"
              >
                <Plus size={15} />
                <span>{submitting ? 'Saving...' : 'Save Playlist'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
