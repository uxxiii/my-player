import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useMusic } from '../context/MusicContext';

interface TopBarProps {
  onToggleSidebar: () => void;
}

const SearchBarForm: React.FC<{ initialQuery: string; onClearRoute: () => void }> = ({
  initialQuery,
  onClearRoute,
}) => {
  const navigate = useNavigate();
  const [query, setQuery] = useState(initialQuery);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search');
  };

  return (
    <form onSubmit={handleSubmit} className="relative flex-1 max-w-md">
      <Search
        size={17}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#B3B3B3]"
      />
      <input
        name="q"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="What do you want to play?"
        className="h-10 w-full rounded-full bg-[#242424] pl-10 pr-9 text-sm text-white placeholder-[#A7A7A7] outline-none transition-all hover:bg-[#2A2A2A] focus:bg-[#2A2A2A] focus:ring-2 focus:ring-white"
      />
      {query && (
        <button
          type="button"
          onClick={() => {
            setQuery('');
            onClearRoute();
          }}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B3B3B3] hover:text-white"
          title="Clear"
        >
          <X size={15} />
        </button>
      )}
    </form>
  );
};

export const TopBar: React.FC<TopBarProps> = ({ onToggleSidebar }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOutAll, isSpotifyConnected } = useMusic();
  const routeQuery = new URLSearchParams(location.search).get('q') ?? '';

  const handleLogout = async () => {
    await signOutAll();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 bg-[#121212]/90 px-4 backdrop-blur-md md:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/70 text-[#B3B3B3] hover:text-white md:hidden"
          title="Menu"
        >
          <Menu size={18} />
        </button>

        <div className="hidden items-center gap-2 sm:flex">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-[#B3B3B3] transition-colors hover:text-white"
            title="Go back"
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-[#B3B3B3] transition-colors hover:text-white"
            title="Go forward"
          >
            <ChevronRight size={18} />
          </button>
        </div>

        <SearchBarForm
          key={routeQuery}
          initialQuery={routeQuery}
          onClearRoute={() => {
            if (location.pathname === '/search') {
              navigate('/search');
            }
          }}
        />
      </div>

      <div className="flex items-center gap-2">
        {isSpotifyConnected && (
          <span className="hidden items-center gap-1.5 rounded-full bg-[#1ED760]/15 px-3 py-1 text-xs font-semibold text-[#1ED760] md:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
            Spotify
          </span>
        )}

        <Link
          to="/settings"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-[#B3B3B3] transition-colors hover:bg-[#242424] hover:text-white"
          title="Settings"
        >
          <Settings size={16} />
        </Link>

        {user ? (
          <div className="flex items-center gap-1.5 rounded-full bg-black/60 p-1 pr-2">
            {user.profileImage ? (
              <img
                src={user.profileImage}
                alt={user.username}
                className="h-7 w-7 rounded-full object-cover"
              />
            ) : (
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#282828] text-xs font-bold text-white">
                {user.username.charAt(0).toUpperCase()}
              </div>
            )}
            <span className="hidden max-w-[100px] truncate text-xs font-semibold text-white sm:inline">
              {user.username}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-full text-[#B3B3B3] transition-colors hover:text-white"
              title="Log out"
            >
              <LogOut size={13} />
            </button>
          </div>
        ) : (
          <Link
            to="/login"
            className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition-transform hover:scale-105"
          >
            Log in
          </Link>
        )}
      </div>
    </header>
  );
};
