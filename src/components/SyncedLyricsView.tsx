import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Mic2 } from 'lucide-react';
import { useMusic } from '../context/MusicContext';
import { api } from '../lib/api';

interface LyricLine {
  time: number;
  text: string;
}

const parseLrc = (lrc: string): LyricLine[] => {
  const lines: LyricLine[] = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.*)/;

  lrc.split('\n').forEach((raw) => {
    const match = raw.match(regex);
    if (!match) return;
    const mins = Number(match[1]);
    const secs = Number(match[2]);
    const frac = match[3] ? Number(match[3].padEnd(3, '0')) / 1000 : 0;
    const text = match[4].trim();
    lines.push({ time: mins * 60 + secs + frac, text: text || '♪' });
  });

  return lines.sort((a, b) => a.time - b.time);
};

interface SyncedLyricsViewProps {
  variant?: 'panel' | 'fullscreen';
}

export const SyncedLyricsView: React.FC<SyncedLyricsViewProps> = ({ variant = 'panel' }) => {
  const { playerState, setCurrentTime } = useMusic();
  const track = playerState.currentTrack;

  const [lyricsData, setLyricsData] = useState<{
    trackId: string;
    plain: string;
    synced: string | null;
    error: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!track) return;
    if (lyricsData?.trackId === track.id) return;

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getLyrics(track.artist, track.title);
        if (!cancelled) {
          setLyricsData({
            trackId: track.id,
            plain: res.lyrics,
            synced: res.syncedLyrics,
            error: !res.lyrics && !res.syncedLyrics ? 'Lyrics not available for this track.' : '',
          });
        }
      } catch {
        if (!cancelled) {
          setLyricsData({
            trackId: track.id,
            plain: '',
            synced: null,
            error: 'Lyrics not available for this track.',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [track, lyricsData?.trackId]);

  const currentData = track && lyricsData?.trackId === track.id ? lyricsData : null;
  const syncedLrc = currentData?.synced ?? null;

  const parsedLines = useMemo(() => (syncedLrc ? parseLrc(syncedLrc) : []), [syncedLrc]);

  const activeIndex = useMemo(() => {
    if (parsedLines.length === 0) return -1;
    const t = playerState.currentTime + 0.15;
    let idx = -1;
    for (let i = 0; i < parsedLines.length; i += 1) {
      if (parsedLines[i].time <= t) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [parsedLines, playerState.currentTime]);

  useEffect(() => {
    if (activeIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeIndex]);

  if (!track) {
    return (
      <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-[#A7A7A7]">
        <Mic2 size={24} className="mb-2" />
        Play a track to see live lyrics.
      </div>
    );
  }

  if (loading || !currentData) {
    return (
      <div className="flex h-52 flex-col items-center justify-center gap-2 text-xs text-[#A7A7A7]">
        <Loader2 size={24} className="animate-spin text-[#1ED760]" />
        <span>Loading lyrics...</span>
      </div>
    );
  }

  if (currentData.error) {
    return (
      <div className="flex h-52 flex-col items-center justify-center px-4 text-center">
        <Mic2 size={24} className="mb-2 text-[#727272]" />
        <p className="text-sm font-medium text-[#A7A7A7]">{currentData.error}</p>
      </div>
    );
  }

  const isFullscreen = variant === 'fullscreen';

  // Time-synced Spotify karaoke view
  if (parsedLines.length > 0) {
    return (
      <div className={isFullscreen ? 'space-y-4 py-8' : 'space-y-2.5 py-2'}>
        <div className="mb-3 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1ED760]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#1ED760]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#1ED760]" />
            Synced · Click any line to jump
          </span>
        </div>

        {parsedLines.map((line, idx) => {
          const isActive = idx === activeIndex;
          const isPast = idx < activeIndex;
          return (
            <button
              key={`${line.time}-${idx}`}
              ref={isActive ? activeLineRef : null}
              type="button"
              onClick={() => setCurrentTime(line.time)}
              className={`block w-full text-left font-display font-bold leading-snug transition-all duration-200 ${
                isFullscreen ? 'text-2xl md:text-3xl' : 'text-[17px]'
              } ${
                isActive
                  ? 'text-white scale-[1.01]'
                  : isPast
                    ? 'text-white/40 hover:text-white/80'
                    : 'text-white/60 hover:text-white'
              }`}
            >
              {line.text}
            </button>
          );
        })}
      </div>
    );
  }

  // Plain unsynced lyrics fallback
  return (
    <div className={isFullscreen ? 'py-4' : 'rounded-xl bg-[#181818] p-4'}>
      {!isFullscreen && (
        <div className="mb-3">
          <p className="text-sm font-bold text-white">{track.title}</p>
          <p className="text-xs text-[#A7A7A7]">{track.artist}</p>
        </div>
      )}
      <p
        className={`whitespace-pre-wrap font-display font-bold leading-relaxed text-white/90 ${
          isFullscreen ? 'text-xl md:text-2xl' : 'text-[15px]'
        }`}
      >
        {currentData.plain}
      </p>
    </div>
  );
};
