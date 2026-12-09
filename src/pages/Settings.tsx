import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Database, Disc3, LogOut } from 'lucide-react';
import { useMusic } from '../context/MusicContext';

const ToggleSwitch: React.FC<{ checked: boolean; onChange: (next: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
      checked ? 'bg-[#1ED760]' : 'bg-[#3E3E3E]'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
        checked ? 'translate-x-6' : 'translate-x-1'
      }`}
    />
  </button>
);

export const Settings: React.FC = () => {
  const {
    user,
    setUser,
    likedTracks,
    playlists,
    recentScrobbles,
    preferences,
    updatePreferences,
    showToast,
    supabaseUserId,
    isSupabaseReady,
    spotifyProfile,
    spotifyDeviceId,
    isSpotifyConnected,
    connectSpotify,
    disconnectSpotify,
    signOutAll,
  } = useMusic();
  const navigate = useNavigate();
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState(user?.email || '');

  const handleSaveProfile = () => {
    if (!user) return;
    setUser({
      ...user,
      username: username.trim() || user.username,
      email: email.trim() || user.email,
    });
    showToast('Profile saved');
  };

  const handleLogout = async () => {
    await signOutAll();
    navigate('/login');
  };

  if (!user) {
    return (
      <div className="main-content max-w-3xl px-6 py-8">
        <h1 className="font-display text-3xl font-extrabold text-white">Settings</h1>
        <p className="mt-2 text-sm text-[#A7A7A7]">Log in to manage your account and connected services.</p>
        <Link
          to="/login"
          className="mt-5 inline-block rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black"
        >
          Log in
        </Link>
      </div>
    );
  }

  return (
    <div className="main-content max-w-3xl px-5 py-6 md:px-8">
      <h1 className="font-display mb-6 text-3xl font-extrabold tracking-tight text-white">
        Settings
      </h1>

      {/* Stats */}
      <section className="mb-6 grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-[#181818] p-4">
          <p className="text-xs text-[#A7A7A7]">Liked Songs</p>
          <p className="font-display mt-1 text-2xl font-extrabold text-white">{likedTracks.length}</p>
        </div>
        <div className="rounded-xl bg-[#181818] p-4">
          <p className="text-xs text-[#A7A7A7]">Playlists</p>
          <p className="font-display mt-1 text-2xl font-extrabold text-white">{playlists.length}</p>
        </div>
        <div className="rounded-xl bg-[#181818] p-4">
          <p className="text-xs text-[#A7A7A7]">Recent Plays</p>
          <p className="font-display mt-1 text-2xl font-extrabold text-white">{recentScrobbles.length}</p>
        </div>
      </section>

      {/* Connected Services */}
      <section className="mb-6 rounded-xl bg-[#181818] p-5">
        <h2 className="mb-4 text-sm font-bold text-white">Connected services</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#232323] p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <Disc3 size={18} className="shrink-0 text-[#1ED760]" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">
                  {isSpotifyConnected ? spotifyProfile?.display_name || 'Spotify' : 'Spotify Premium'}
                </p>
                <p className="truncate text-xs text-[#A7A7A7]">
                  {isSpotifyConnected
                    ? spotifyDeviceId
                      ? 'Web Playback SDK active'
                      : 'Connected (Web API)'
                    : 'Stream full tracks & library'}
                </p>
              </div>
            </div>
            {isSpotifyConnected ? (
              <button
                type="button"
                onClick={disconnectSpotify}
                className="shrink-0 rounded-full border border-white/20 px-3.5 py-1.5 text-xs font-bold text-white hover:border-white"
              >
                Disconnect
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void connectSpotify()}
                className="shrink-0 rounded-full bg-[#1ED760] px-4 py-1.5 text-xs font-bold text-black hover:bg-[#3BE477]"
              >
                Connect
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg bg-[#232323] p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <Database size={18} className="shrink-0 text-white" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Supabase Cloud</p>
                <p className="truncate text-xs text-[#A7A7A7]">
                  {supabaseUserId
                    ? 'Synced to Postgres'
                    : isSupabaseReady
                      ? 'Sign in with email to enable cloud sync'
                      : 'Not configured'}
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold ${
                supabaseUserId ? 'bg-[#1ED760]/15 text-[#1ED760]' : 'bg-white/10 text-[#A7A7A7]'
              }`}
            >
              {supabaseUserId ? 'Synced' : 'Ready'}
            </span>
          </div>
        </div>
      </section>

      {/* Playback */}
      <section className="mb-6 rounded-xl bg-[#181818] p-5">
        <h2 className="mb-4 text-sm font-bold text-white">Playback</h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-white">Autoplay</p>
              <p className="text-xs text-[#A7A7A7]">Keep playing similar songs when your queue ends</p>
            </div>
            <ToggleSwitch
              checked={preferences.autoPlay}
              onChange={(autoPlay) => updatePreferences({ autoPlay })}
            />
          </div>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-white">Notifications</p>
              <p className="text-xs text-[#A7A7A7]">Show toast confirmations for queue and library actions</p>
            </div>
            <ToggleSwitch
              checked={preferences.notifications}
              onChange={(notifications) => updatePreferences({ notifications })}
            />
          </div>
        </div>
      </section>

      {/* Profile */}
      <section className="mb-6 rounded-xl bg-[#181818] p-5">
        <h2 className="mb-4 text-sm font-bold text-white">Profile</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A7A7A7]">Display name</label>
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="w-full rounded-md bg-[#242424] px-3.5 py-2 text-sm text-white outline-none focus:ring-1 focus:ring-white/30"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#A7A7A7]">Email</label>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="w-full rounded-md bg-[#242424] px-3.5 py-2 text-sm text-white outline-none focus:ring-1 focus:ring-white/30"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={handleSaveProfile}
          className="mt-4 rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:scale-[1.02]"
        >
          Save
        </button>
      </section>

      {/* Sign out */}
      <section className="flex items-center justify-between rounded-xl bg-[#181818] p-5">
        <div>
          <p className="text-sm font-bold text-white">Log out</p>
          <p className="text-xs text-[#A7A7A7]">End your session on this device</p>
        </div>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-2 text-xs font-bold text-white hover:border-white"
        >
          <LogOut size={14} />
          <span>Log out</span>
        </button>
      </section>
    </div>
  );
};
