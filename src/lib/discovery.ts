import { api } from './api';
import type { ScrobbleEntry, Track } from '../types';

const normalize = (value: string) => value.trim().toLowerCase();
const STOPWORDS = new Set([
  'the',
  'and',
  'feat',
  'with',
  'for',
  'from',
  'remix',
  'edit',
  'version',
  'official',
  'audio',
  'video',
  'live',
]);

const tokenize = (value: string) =>
  normalize(value)
    .split(/[^a-z0-9]+/g)
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));

const trackSignature = (track: Track) =>
  `${normalize(track.title)}::${normalize(track.artist)}`;

const dedupeTracks = (tracks: Track[], excludedIds: Set<string>, excludedSigs = new Set<string>()) => {
  const seenIds = new Set<string>();
  const seenSigs = new Set<string>();

  return tracks.filter((track) => {
    const sig = trackSignature(track);
    if (excludedIds.has(track.id) || excludedSigs.has(sig) || seenIds.has(track.id) || seenSigs.has(sig)) {
      return false;
    }
    seenIds.add(track.id);
    seenSigs.add(sig);
    return true;
  });
};

const mergeUniqueTracks = (tracks: Track[]) => {
  const seenIds = new Set<string>();
  const seenSigs = new Set<string>();
  return tracks.filter((track) => {
    const sig = trackSignature(track);
    if (seenIds.has(track.id) || seenSigs.has(sig)) return false;
    seenIds.add(track.id);
    seenSigs.add(sig);
    return true;
  });
};

/**
 * Spotify-style artist diversity interleaver:
 * Prevents the same artist from appearing back-to-back repeatedly while keeping
 * top-scored tracks near the front.
 */
const diversifyByArtist = (tracks: Track[], maxPerArtist = 3): Track[] => {
  const artistCounts = new Map<string, number>();
  const remaining = [...tracks];
  const result: Track[] = [];

  while (remaining.length > 0) {
    const lastArtist = result.length > 0 ? normalize(result[result.length - 1].artist) : '';
    let pickIdx = remaining.findIndex((track) => {
      const a = normalize(track.artist);
      return a !== lastArtist && (artistCounts.get(a) ?? 0) < maxPerArtist;
    });

    if (pickIdx === -1) {
      pickIdx = remaining.findIndex((track) => (artistCounts.get(normalize(track.artist)) ?? 0) < maxPerArtist);
    }

    if (pickIdx === -1) break;

    const [picked] = remaining.splice(pickIdx, 1);
    const artistKey = normalize(picked.artist);
    artistCounts.set(artistKey, (artistCounts.get(artistKey) ?? 0) + 1);
    result.push(picked);
  }

  return result;
};

/**
 * Weighted taste profile from recent listening (with recency decay) + liked songs.
 */
export const getPersonalizationSeedArtists = (
  recentScrobbles: ScrobbleEntry[],
  likedTracks: Track[],
  focusedTrack?: Track | null
) => {
  const scores = new Map<string, { name: string; score: number }>();

  const bump = (artist: string | undefined, weight: number) => {
    if (!artist?.trim()) return;
    const key = normalize(artist);
    const current = scores.get(key);
    scores.set(key, { name: current?.name ?? artist.trim(), score: (current?.score ?? 0) + weight });
  };

  bump(focusedTrack?.artist, 10);
  recentScrobbles.slice(0, 15).forEach((entry, idx) => {
    // Recency decay: most recent tracks weigh more
    bump(entry.track.artist, Math.max(1.5, 6 - idx * 0.35));
  });
  likedTracks.slice(0, 20).forEach((track) => bump(track.artist, 4));

  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.name);
};

export const buildSmartQueue = async ({
  focusedTrack,
  recentScrobbles,
  likedTracks,
  excludedTrackIds = [],
}: {
  focusedTrack: Track;
  recentScrobbles: ScrobbleEntry[];
  likedTracks: Track[];
  excludedTrackIds?: string[];
}) => {
  const seedArtists = getPersonalizationSeedArtists(recentScrobbles, likedTracks, focusedTrack).slice(0, 6);
  const seedTitles = [
    ...tokenize(focusedTrack.title),
    ...recentScrobbles.slice(0, 6).flatMap((entry) => tokenize(entry.track.title)),
  ].slice(0, 12);

  const excludedIds = new Set<string>([focusedTrack.id, ...excludedTrackIds]);
  const excludedSigs = new Set<string>([trackSignature(focusedTrack)]);

  const [relatedRes, searchFallback] = await Promise.all([
    api
      .getRelatedRecommendations({
        artist: focusedTrack.artist,
        title: focusedTrack.title,
        album: focusedTrack.album,
        seedArtists,
        seedTitles,
        excludeTrackIds: [...excludedIds],
      })
      .catch(() => ({ tracks: [] as Track[] })),
    api.searchTracks(focusedTrack.artist).catch(() => ({ tracks: [] as Track[] })),
  ]);

  const combined = dedupeTracks(
    [...relatedRes.tracks, ...searchFallback.tracks],
    excludedIds,
    excludedSigs
  );

  // Score tracks: boost ad-free full audio + seed artist match + genre/album match
  const seedArtistSet = new Set(seedArtists.map(normalize));
  const focusedTokens = new Set(tokenize(`${focusedTrack.title} ${focusedTrack.album}`));

  const ranked = [...combined].sort((a, b) => {
    const score = (t: Track) => {
      let s = 0;
      if (t.playbackType === 'full_audio' || t.playbackType === 'spotify') s += 4;
      if (normalize(t.artist) === normalize(focusedTrack.artist)) s += 5;
      if (seedArtistSet.has(normalize(t.artist))) s += 4;
      const tokens = tokenize(`${t.title} ${t.album}`);
      s += tokens.filter((tok) => focusedTokens.has(tok)).length * 2;
      return s;
    };
    return score(b) - score(a);
  });

  const diversified = diversifyByArtist(ranked, 3).slice(0, 24);
  return mergeUniqueTracks([focusedTrack, ...diversified]);
};

export const loadPersonalizedRecommendations = async ({
  recentScrobbles,
  likedTracks,
  fallbackArtist,
}: {
  recentScrobbles: ScrobbleEntry[];
  likedTracks: Track[];
  fallbackArtist?: string;
}) => {
  const seedArtists = getPersonalizationSeedArtists(recentScrobbles, likedTracks).slice(0, 6);
  if (seedArtists.length === 0 && fallbackArtist) {
    seedArtists.push(fallbackArtist);
  }

  const listenedTrackIds = new Set(recentScrobbles.slice(0, 10).map((entry) => entry.track.id));
  const seedTrack = recentScrobbles[0]?.track ?? likedTracks[0];

  const { tracks } = await api
    .getRelatedRecommendations({
      artist: seedTrack?.artist ?? fallbackArtist,
      title: seedTrack?.title,
      album: seedTrack?.album,
      seedArtists,
      seedTitles: recentScrobbles.flatMap((entry) => tokenize(entry.track.title)).slice(0, 12),
      excludeTrackIds: [...listenedTrackIds],
    })
    .catch(() => ({ tracks: [] as Track[] }));

  const primary = dedupeTracks(tracks, listenedTrackIds);
  if (primary.length >= 8) {
    return diversifyByArtist(primary, 2).slice(0, 20);
  }

  const fallback =
    seedTrack?.artist || fallbackArtist
      ? await api.getRecommendations(seedTrack?.artist ?? fallbackArtist ?? 'popular').catch(() => ({ tracks: [] as Track[] }))
      : { tracks: [] as Track[] };

  return diversifyByArtist(
    mergeUniqueTracks([...primary, ...dedupeTracks(fallback.tracks, listenedTrackIds)]),
    2
  ).slice(0, 20);
};

export const loadPlaylistRecommendations = async ({
  playlistTracks,
  fallbackArtist,
}: {
  playlistTracks: Track[];
  fallbackArtist?: string;
}) => {
  const seedTrack = playlistTracks[0];
  const seedArtists = playlistTracks
    .map((track) => track.artist)
    .filter((artist, index, artists) => artists.findIndex((value) => normalize(value) === normalize(artist)) === index)
    .slice(0, 5);

  if (seedArtists.length === 0 && fallbackArtist) {
    seedArtists.push(fallbackArtist);
  }

  const seedTitles = playlistTracks.flatMap((track) => tokenize(track.title)).slice(0, 12);
  const excludeTrackIds = new Set(playlistTracks.map((track) => track.id));

  const { tracks } = await api
    .getRelatedRecommendations({
      artist: seedTrack?.artist ?? fallbackArtist,
      title: seedTrack?.title,
      album: seedTrack?.album,
      seedArtists,
      seedTitles,
      excludeTrackIds: [...excludeTrackIds],
    })
    .catch(() => ({ tracks: [] as Track[] }));

  const primary = dedupeTracks(tracks, excludeTrackIds);
  if (primary.length >= 6) {
    return diversifyByArtist(primary, 2);
  }

  const fallback =
    seedTrack?.artist || fallbackArtist
      ? await api.getRecommendations(seedTrack?.artist ?? fallbackArtist ?? 'popular').catch(() => ({ tracks: [] as Track[] }))
      : { tracks: [] as Track[] };

  return diversifyByArtist(
    mergeUniqueTracks([...primary, ...dedupeTracks(fallback.tracks, excludeTrackIds)]),
    2
  );
};

export const buildContextualQueue = async ({
  focusedTrack,
  contextTracks,
  recentScrobbles,
  likedTracks,
  excludedTrackIds = [],
}: {
  focusedTrack: Track;
  contextTracks: Track[];
  recentScrobbles: ScrobbleEntry[];
  likedTracks: Track[];
  excludedTrackIds?: string[];
}) => {
  const queueSeedIds = new Set<string>([focusedTrack.id, ...excludedTrackIds]);
  const queueSeedTracks = [focusedTrack, ...contextTracks.filter((track) => track.id !== focusedTrack.id)];
  const recommendations = await buildSmartQueue({
    focusedTrack,
    recentScrobbles,
    likedTracks,
    excludedTrackIds: [...queueSeedIds, ...contextTracks.map((t) => t.id)],
  });

  return mergeUniqueTracks([
    ...queueSeedTracks,
    ...recommendations.slice(1).filter((track) => !queueSeedIds.has(track.id)),
  ]);
};
