import React from 'react';
import { Music2 } from 'lucide-react';
import type { Playlist } from '../types';

interface PlaylistCoverProps {
  playlist: Playlist;
  className?: string;
  iconSize?: number;
}

export const PlaylistCover: React.FC<PlaylistCoverProps> = ({
  playlist,
  className = 'h-12 w-12 rounded-lg',
  iconSize = 18,
}) => {
  if (playlist.imageUrl) {
    return (
      <img
        src={playlist.imageUrl}
        alt={playlist.name}
        className={`shrink-0 object-cover ${className}`}
      />
    );
  }

  const covers = playlist.tracks
    .map((t) => t.imageUrl)
    .filter(Boolean)
    .filter((url, idx, arr) => arr.indexOf(url) === idx)
    .slice(0, 4);

  if (covers.length >= 4) {
    return (
      <div className={`grid shrink-0 grid-cols-2 grid-rows-2 overflow-hidden bg-[#282828] ${className}`}>
        {covers.map((url, idx) => (
          <img key={idx} src={url} alt="" className="h-full w-full object-cover" />
        ))}
      </div>
    );
  }

  if (covers.length > 0) {
    return (
      <img
        src={covers[0]}
        alt={playlist.name}
        className={`shrink-0 object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-[#282828] text-[#A7A7A7] ${className}`}
    >
      <Music2 size={iconSize} />
    </div>
  );
};
