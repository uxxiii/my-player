import React, { useEffect, useState } from 'react';
import { Check, Loader2, Plus, Search as SearchIcon } from 'lucide-react';
import { api } from '../lib/api';
import type { Track } from '../types';

interface TrackSearchPickerProps {
  onTrackSelect: (track: Track) => void;
  selectedTrackIds?: string[];
  placeholder?: string;
  resultsHeightClassName?: string;
}

export const TrackSearchPicker: React.FC<TrackSearchPickerProps> = ({
  onTrackSelect,
  selectedTrackIds = [],
  placeholder = 'Search for songs...',
  resultsHeightClassName = 'max-h-72',
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) return;

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const { tracks } = await api.searchTracks(trimmed);
        if (!cancelled) setResults(tracks);
      } catch (error) {
        console.error('Track search failed:', error);
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const visibleResults = query.trim() ? results : [];
  const isSearching = query.trim() ? loading : false;

  return (
    <div className="space-y-3">
      <div className="relative">
        <SearchIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#A7A7A7]" size={15} />
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={placeholder}
          className="w-full rounded-md bg-[#242424] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#8E8E8E] outline-none focus:ring-1 focus:ring-white/30"
        />
      </div>

      {isSearching && (
        <div className="flex items-center gap-2 text-xs text-[#A7A7A7]">
          <Loader2 size={14} className="animate-spin text-[#1ED760]" />
          <span>Searching...</span>
        </div>
      )}

      {visibleResults.length > 0 && (
        <div className={`overflow-y-auto rounded-lg bg-[#121212] p-1 ${resultsHeightClassName}`}>
          {visibleResults.map((track) => {
            const isSelected = selectedTrackIds.includes(track.id);

            return (
              <div
                key={track.id}
                className="flex items-center gap-3 rounded-md px-3 py-2 hover:bg-white/[0.06]"
              >
                <img
                  src={track.imageUrl}
                  alt={track.title}
                  className="h-10 w-10 rounded object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-white">{track.title}</p>
                  <p className="truncate text-xs text-[#A7A7A7]">{track.artist}</p>
                </div>
                <button
                  type="button"
                  disabled={isSelected}
                  onClick={() => onTrackSelect(track)}
                  className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
                    isSelected
                      ? 'border-[#1ED760]/40 text-[#1ED760]'
                      : 'border-white/25 text-white hover:border-white'
                  }`}
                >
                  {isSelected ? <Check size={13} /> : <Plus size={13} />}
                  <span>{isSelected ? 'Added' : 'Add'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {query.trim() && !isSearching && visibleResults.length === 0 && (
        <p className="py-4 text-center text-xs text-[#A7A7A7]">
          No matching tracks found.
        </p>
      )}
    </div>
  );
};
