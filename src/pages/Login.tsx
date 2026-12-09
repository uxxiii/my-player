import React, { useMemo, useState } from 'react';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { parseGoogleCredential } from '../lib/googleAuth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { UxxifyLogo } from '../components/UxxifyLogo';

export const Login: React.FC = () => {
  const navigate = useNavigate();
  const { setUser, user, showToast } = useMusic();
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const googleClientId = useMemo(() => import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '', []);

  const handleLoginSuccess = (response: CredentialResponse) => {
    const profile = parseGoogleCredential(response.credential);
    if (!profile?.sub || !profile.email) {
      setError('Google sign-in failed to return profile details.');
      return;
    }

    const username = profile.name?.trim() || profile.email.split('@')[0];
    setUser({
      id: profile.sub,
      username,
      email: profile.email,
      profileImage: profile.picture,
      playlists: user?.playlists ?? [],
      likedTracks: user?.likedTracks ?? [],
      provider: 'google',
    });

    navigate('/');
  };

  const handleSupabaseAuth = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!supabase || !email.trim() || !password) return;

    setSubmitting(true);
    setError('');
    setNotice('');

    try {
      if (authMode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpError) throw signUpError;
        if (data.session) {
          showToast('Signed up');
          navigate('/');
        } else {
          setNotice('Check your email to confirm your account, then log in.');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) throw signInError;
        showToast('Welcome back');
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestContinue = () => {
    setUser({
      id: 'guest-listener',
      username: 'Guest',
      email: 'guest@uxxify.local',
      playlists: user?.playlists ?? [],
      likedTracks: user?.likedTracks ?? [],
      provider: 'guest',
    });
    navigate('/');
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-black p-6 text-white">
      <div className="w-full max-w-[420px] rounded-2xl bg-[#121212] p-8 shadow-2xl">
        <div className="mb-7 flex flex-col items-center text-center">
          <UxxifyLogo size="lg" />
          <h1 className="font-display mt-5 text-2xl font-extrabold tracking-tight text-white">
            Listen free, zero ads
          </h1>
          <p className="mt-1.5 text-xs text-[#A7A7A7]">
            No Spotify Premium required. Sign in to sync playlists or jump straight in.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGuestContinue}
          className="mb-4 flex w-full items-center justify-center rounded-full bg-[#1ED760] py-3 text-sm font-bold text-black transition-transform hover:scale-[1.02] hover:bg-[#3BE477]"
        >
          Start Listening Free
        </button>

        {googleClientId && (
          <div className="mb-3 flex justify-center">
            <GoogleLogin
              onSuccess={handleLoginSuccess}
              onError={() => setError('Google sign-in failed.')}
              shape="pill"
              size="large"
              text="continue_with"
              theme="filled_black"
              width="356"
            />
          </div>
        )}

        {isSupabaseConfigured && (
          <>
            <div className="my-6 flex items-center gap-3">
              <span className="h-px flex-1 bg-[#282828]" />
              <span className="text-xs font-medium text-[#727272]">or</span>
              <span className="h-px flex-1 bg-[#282828]" />
            </div>

            <form onSubmit={(e) => void handleSupabaseAuth(e)} className="space-y-3.5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-white">Email address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="name@domain.com"
                  className="w-full rounded-md border border-[#3E3E3E] bg-[#121212] px-3.5 py-2.5 text-sm text-white placeholder-[#727272] outline-none focus:border-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-white">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Password"
                  className="w-full rounded-md border border-[#3E3E3E] bg-[#121212] px-3.5 py-2.5 text-sm text-white placeholder-[#727272] outline-none focus:border-white"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 flex w-full items-center justify-center rounded-full bg-white py-3 text-sm font-bold text-black transition-transform hover:scale-[1.02] disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : authMode === 'signin' ? (
                  'Log In'
                ) : (
                  'Sign Up'
                )}
              </button>
            </form>

            <div className="mt-4 text-center text-xs text-[#A7A7A7]">
              {authMode === 'signin' ? (
                <>
                  Don’t have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className="font-semibold text-white underline"
                  >
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => setAuthMode('signin')}
                    className="font-semibold text-white underline"
                  >
                    Log in
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {error && (
          <div className="mt-4 rounded-lg bg-red-500/15 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="mt-4 rounded-lg bg-[#1ED760]/15 px-3.5 py-2.5 text-xs text-[#1ED760]">
            {notice}
          </div>
        )}
      </div>
    </div>
  );
};
