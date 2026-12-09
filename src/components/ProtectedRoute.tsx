import { Navigate, Routes, Route } from 'react-router-dom';
import { useMusic } from '../context/MusicContext';
import { Login } from '../pages/Login';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { Navigation } from './Navigation';
import { PlaylistComposer } from './PlaylistComposer';
import { Player } from './Player';
import { TopBar } from './TopBar';
import { YouTubeHostBridge } from './YouTubeHostBridge';
import { Home } from '../pages/Home';
import { Search } from '../pages/Search';
import { Playlist } from '../pages/Playlist';
import { Settings } from '../pages/Settings';
import { LikedSongs } from '../pages/LikedSongs';
import { SpotifyCallback } from '../pages/SpotifyCallback';
import { NowPlayingPanel } from './NowPlayingPanel';
import { ExpandedPlayerModal } from './ExpandedPlayerModal';

const LEFT_PANEL_MIN = 240;
const LEFT_PANEL_MAX = 360;
const LEFT_PANEL_RAIL = 76;
const RIGHT_PANEL_MIN = 280;
const RIGHT_PANEL_MAX = 400;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

const ResizeHandle: React.FC<{ onPointerDown: () => void; className?: string }> = ({
  onPointerDown,
  className = '',
}) => (
  <button
    type="button"
    aria-label="Resize panel"
    onPointerDown={onPointerDown}
    className={`app-resize-handle ${className}`}
  >
    <span className="app-resize-handle__line" />
  </button>
);

function AppContent() {
  const { isRightPanelOpen, toastMessage } = useMusic();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isCreatePlaylistOpen, setIsCreatePlaylistOpen] = useState(false);
  const [isLeftPanelCollapsed, setIsLeftPanelCollapsed] = useState(false);
  const [leftPanelWidth, setLeftPanelWidth] = useState(272);
  const [rightPanelWidth, setRightPanelWidth] = useState(320);
  const [draggingPanel, setDraggingPanel] = useState<'left' | 'right' | null>(null);

  useEffect(() => {
    if (!draggingPanel) return;

    const handlePointerMove = (event: PointerEvent) => {
      if (draggingPanel === 'left') {
        setLeftPanelWidth(clamp(event.clientX - 8, LEFT_PANEL_MIN, LEFT_PANEL_MAX));
        return;
      }
      setRightPanelWidth(clamp(window.innerWidth - event.clientX - 8, RIGHT_PANEL_MIN, RIGHT_PANEL_MAX));
    };

    const handlePointerUp = () => setDraggingPanel(null);

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [draggingPanel]);

  const layoutStyle = {
    '--player-height': '84px',
  } as CSSProperties;

  const desktopLeftPanelWidth = isLeftPanelCollapsed ? LEFT_PANEL_RAIL : leftPanelWidth;

  return (
    <div className="relative h-screen overflow-hidden bg-black text-white" style={layoutStyle}>
      {/* Mobile Sidebar */}
      <div
        className={`fixed inset-y-0 left-0 z-50 w-72 p-2 transition-transform duration-200 md:hidden ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-full overflow-hidden rounded-xl bg-[#121212]">
          <Navigation
            onNavigate={() => setMobileSidebarOpen(false)}
            onOpenCreatePlaylist={() => {
              setMobileSidebarOpen(false);
              setIsCreatePlaylistOpen(true);
            }}
          />
        </div>
      </div>

      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 md:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* Spotify Desktop 3-Pane Frame */}
      <div className="flex h-full min-h-0 p-2 pb-[var(--player-height)]">
        <div
          className="hidden h-full shrink-0 overflow-hidden rounded-xl bg-[#121212] md:block"
          style={{ width: desktopLeftPanelWidth }}
        >
          <Navigation
            isCollapsed={isLeftPanelCollapsed}
            onToggleCollapse={() => setIsLeftPanelCollapsed((prev) => !prev)}
            onOpenCreatePlaylist={() => setIsCreatePlaylistOpen(true)}
          />
        </div>

        {!isLeftPanelCollapsed ? (
          <ResizeHandle onPointerDown={() => setDraggingPanel('left')} className="hidden md:flex" />
        ) : (
          <div className="hidden w-2 shrink-0 md:block" />
        )}

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl bg-[#121212]">
          <TopBar onToggleSidebar={() => setMobileSidebarOpen((prev) => !prev)} />
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/search" element={<Search />} />
              <Route path="/playlist/:id" element={<Playlist />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/liked" element={<LikedSongs />} />
              <Route path="/callback" element={<SpotifyCallback />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </main>

        {isRightPanelOpen && (
          <>
            <ResizeHandle onPointerDown={() => setDraggingPanel('right')} className="hidden lg:flex" />
            <div
              className="hidden h-full shrink-0 overflow-hidden rounded-xl bg-[#121212] lg:block"
              style={{ width: rightPanelWidth }}
            >
              <NowPlayingPanel />
            </div>
          </>
        )}
      </div>

      {/* Crisp Toast */}
      {toastMessage && (
        <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] -translate-x-1/2">
          <div className="rounded-lg bg-[#2E77D0] px-4 py-2 text-xs font-semibold text-white shadow-xl">
            {toastMessage}
          </div>
        </div>
      )}

      <YouTubeHostBridge />
      <Player />
      <ExpandedPlayerModal />

      <PlaylistComposer
        isOpen={isCreatePlaylistOpen}
        onClose={() => setIsCreatePlaylistOpen(false)}
      />
    </div>
  );
}

export const AuthGuard: React.FC = () => {
  const { user } = useMusic();

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/callback" element={<SpotifyCallback />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return <AppContent />;
};

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { user } = useMusic();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
};
