export const formatDuration = (seconds: number): string => {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

export const formatTotalDuration = (tracks: { duration: number }[]): string => {
  const totalSeconds = tracks.reduce((sum, item) => sum + (item.duration || 0), 0);
  if (!totalSeconds) return '0 min';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.max(1, Math.round((totalSeconds % 3600) / 60));
  if (hrs > 0) return `${hrs} hr ${mins} min`;
  return `${mins} min`;
};

export const getGreetingByTime = (): string => {
  const hour = new Date().getHours();
  if (hour < 5) return 'Late night sessions';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'After hours';
};
