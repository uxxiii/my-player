import React, { useMemo, useState } from 'react';
import {
  Heart,
  Home,
  Library,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useMusic } from '../context/MusicContext';
import { UxxifyLogo } from './UxxifyLogo';
import { PlaylistCover } from './PlaylistCover';

interface NavigationProps {
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onOpenCreatePlaylist?: () => void;
  onNavigate?: () => void;
}

export const Navigation: React.FC<NavigationProps> = ({
  isCollapsed = false,
  onToggleCollapse,
  onOpenCreatePlaylist,
  onNavigate,
}) => {
  const { playlists, likedTracks } = useMusic();
  const [libraryFilter, setLibraryFilter] = useState('');

  const filteredPlaylists = useMemo(() => {
    const q = libraryFilter.trim().toLowerCase();
    if (!q) return playlists;
    return playlists.filter((p) => p.name.toLowerCase().includes(q));
  }, [playlists, libraryFilter]);

  return (
    <div className="flex h-full flex-col bg-[#121212]">
      {/* Brand */}
      <div
        className={`flex items-center ${
          isCollapsed ? 'justify-center px-2 pt-4 pb-3' : 'justify-between px-4 pt-4 pb-3'
        }`}
      >
        <NavLink to="/" onClick={onNavigate} title="Uxxify">
          <UxxifyLogo compact={isCollapsed} size="md" />
        </NavLink>
      </div>

      {/* Primary Nav */}
      <nav className={`px-2.5 pb-3 ${isCollapsed ? 'flex flex-col items-center gap-1' : 'space-y-1'}`}>
        <NavLink
          to="/"
          end
          onClick={onNavigate}
          title="Home"
          className={({ isActive }) =>
            `flex items-center rounded-lg font-semibold transition-colors ${
              isCollapsed ? 'h-11 w-11 justify-center' : 'gap-3.5 px-3 py-2.5 text-sm'
            } ${isActive ? 'bg-[#232323] text-white' : 'text-[#B3B3B3] hover:text-white'}`
          }
        >
          <Home size={20} />
          {!isCollapsed && <span>Home</span>}
        </NavLink>

        <NavLink
          to="/search"
          onClick={onNavigate}
          title="Search"
          className={({ isActive }) =>
            `flex items-center rounded-lg font-semibold transition-colors ${
              isCollapsed ? 'h-11 w-11 justify-center' : 'gap-3.5 px-3 py-2.5 text-sm'
            } ${isActive ? 'bg-[#232323] text-white' : 'text-[#B3B3B3] hover:text-white'}`
          }
        >
          <Search size={20} />
          {!isCollapsed && <span>Search</span>}
        </NavLink>
      </nav>

      <div className="mx-3 h-px bg-[#242424]" />

      {/* Your Library */}
      <div className={`flex min-h-0 flex-1 flex-col pt-3 ${isCollapsed ? 'items-center px-2' : 'px-2.5'}`}>
        <div
          className={`mb-2 flex items-center ${
            isCollapsed ? 'flex-col gap-2' : 'justify-between px-2'
          }`}
        >
          <button
            type="button"
            onClick={onToggleCollapse}
            className="inline-flex items-center gap-2.5 text-sm font-bold text-[#B3B3B3] transition-colors hover:text-white"
            title={isCollapsed ? 'Expand Your Library' : 'Collapse Your Library'}
          >
            {isCollapsed ? <PanelLeftOpen size={20} /> : <Library size={20} />}
            {!isCollapsed && <span>Your Library</span>}
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenCreatePlaylist}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#B3B3B3] transition-colors hover:bg-[#232323] hover:text-white"
              title="Create playlist"
            >
              <Plus size={18} />
            </button>
            {onToggleCollapse && !isCollapsed && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="hidden h-8 w-8 items-center justify-center rounded-full text-[#B3B3B3] transition-colors hover:bg-[#232323] hover:text-white md:inline-flex"
                title="Collapse sidebar"
              >
                <PanelLeftClose size={16} />
              </button>
            )}
          </div>
        </div>

        {!isCollapsed && playlists.length > 3 && (
          <div className="mb-2 px-1">
            <input
              type="text"
              value={libraryFilter}
              onChange={(event) => setLibraryFilter(event.target.value)}
              placeholder="Search in Your Library"
              className="w-full rounded-md bg-[#1F1F1F] px-3 py-1.5 text-xs text-white placeholder-[#8E8E8E] outline-none focus:ring-1 focus:ring-white/25"
            />
          </div>
        )}

        <div className={`min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-3 no-scrollbar ${isCollapsed ? 'flex flex-col items-center' : ''}`}>
          {/* Liked Songs */}
          <NavLink
            to="/liked"
            onClick={onNavigate}
            title="Liked Songs"
            className={({ isActive }) =>
              `playlist-item flex items-center ${
                isCollapsed ? 'h-12 w-12 justify-center p-0' : 'gap-3'
              } ${isActive ? 'bg-[#232323]' : ''}`
            }
          >
            <div
              className={`flex shrink-0 items-center justify-center rounded-md bg-gradient-to-br from-[#450AF5] via-[#6D47F5] to-[#C4EFD9] text-white ${
                isCollapsed ? 'h-10 w-10' : 'h-12 w-12'
              }`}
            >
              <Heart size={isCollapsed ? 17 : 19} fill="currentColor" />
            </div>
            {!isCollapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white">Liked Songs</p>
                <p className="truncate text-xs text-[#A7A7A7]">
                  Playlist · {likedTracks.length} {likedTracks.length === 1 ? 'song' : 'songs'}
                </p>
              </div>
            )}
          </NavLink>

          {/* Playlists */}
          {filteredPlaylists.map((playlist) => (
            <NavLink
              key={playlist.id}
              to={`/playlist/${playlist.id}`}
              onClick={onNavigate}
              title={playlist.name}
              className={({ isActive }) =>
                `playlist-item flex items-center ${
                  isCollapsed ? 'h-12 w-12 justify-center p-0' : 'gap-3'
                } ${isActive ? 'bg-[#232323]' : ''}`
              }
            >
              <PlaylistCover
                playlist={playlist}
                className={isCollapsed ? 'h-10 w-10 rounded-md' : 'h-12 w-12 rounded-md'}
                iconSize={18}
              />

              {!isCollapsed && (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{playlist.name}</p>
                  <p className="truncate text-xs text-[#A7A7A7]">
                    Playlist · {playlist.tracks.length} {playlist.tracks.length === 1 ? 'song' : 'songs'}
                  </p>
                </div>
              )}
            </NavLink>
          ))}

          {!isCollapsed && playlists.length === 0 && (
            <div className="mt-3 rounded-xl bg-[#1F1F1F] p-4">
              <p className="text-sm font-bold text-white">Create your first playlist</p>
              <p className="mt-1 text-xs text-[#B3B3B3]">It’s easy, we’ll help you put it together.</p>
              <button
                type="button"
                onClick={onOpenCreatePlaylist}
                className="mt-3.5 rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black transition-transform hover:scale-105"
              >
                Create playlist
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
