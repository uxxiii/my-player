import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { exchangeSpotifyCode, spotifyApi } from '../lib/spotify';
import { useMusic } from '../context/MusicContext';
import { UxxifyLogo } from '../components/UxxifyLogo';

export const SpotifyCallback: React.FC = () => {
  const navigate = useNavigate();
  const { setUser, user, refreshSpotifyConnection, showToast } = useMusic();

  const initialParams = new URLSearchParams(window.location.search);
  const code = initialParams.get('code');
  const authError = initialParams.get('error');
  const initialError = authError
    ? `Spotify authorization was cancelled (${authError}).`
    : !code
      ? 'Missing authorization code from Spotify.'
      : '';

  const [runtimeError, setRuntimeError] = useState('');
  const error = initialError || runtimeError;

  useEffect(() => {
    if (!code || authError) return;

    let cancelled = false;
    const finishAuth = async () => {
      try {
        await exchangeSpotifyCode(code);
        const profile = await spotifyApi.getProfile();
        if (cancelled) return;

        if (!user) {
          setUser({
            id: `spotify-${profile.id}`,
            username: profile.display_name || 'Spotify User',
            email: profile.email || `${profile.id}@spotify.local`,
            profileImage: profile.images?.[0]?.url,
            playlists: [],
            likedTracks: [],
            provider: 'spotify',
          });
        }

        await refreshSpotifyConnection();
        showToast(`Connected Spotify (${profile.product === 'premium' ? 'Premium' : 'Free'})`);
        navigate('/', { replace: true });
      } catch (err) {
        if (!cancelled) {
          setRuntimeError(err instanceof Error ? err.message : 'Failed to connect Spotify.');
        }
      }
    };

    void finishAuth();
    return () => {
      cancelled = true;
    };
    // Run once per OAuth code
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authError, code]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-black p-6 text-white">
      <div className="w-full max-w-sm rounded-2xl bg-[#121212] p-8 text-center">
        <div className="mb-5 flex justify-center">
          <UxxifyLogo size="md" />
        </div>
        {error ? (
          <>
            <h1 className="font-display text-xl font-bold text-white">Couldn’t connect Spotify</h1>
            <p className="mt-2 text-xs text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="mt-6 rounded-full bg-white px-5 py-2 text-xs font-bold text-black"
            >
              Back to Login
            </button>
          </>
        ) : (
          <>
            <h1 className="font-display text-xl font-bold text-white">Connecting Spotify...</h1>
            <Loader2 size={24} className="mx-auto mt-5 animate-spin text-[#1ED760]" />
          </>
        )}
      </div>
    </div>
  );
};
