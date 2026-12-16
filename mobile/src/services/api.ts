import { Track } from '../types/music';

export const DEFAULT_SERVER_URL = 'https://pulsewave-server-i31o.onrender.com';

export const DEMO_TRACKS: Track[] = [
  {
    id: 'demo_neon_horizon',
    title: 'Neon Horizon (Ambient Synth)',
    artist: 'PulseWave Originals',
    album: 'Midnight Sessions',
    artwork: 'https://images.unsplash.com/photo-1614149162883-504ce4d13909?w=600&q=80',
    durationMs: 185000,
    sourceType: 'demo',
    streamUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    previewUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
    mimeType: 'audio/mpeg',
    isFullTrack: true,
  },
  {
    id: 'demo_velvet_echo',
    title: 'Velvet Echoes',
    artist: 'Luna Drift',
    album: 'After Hours',
    artwork: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=600&q=80',
    durationMs: 210000,
    sourceType: 'demo',
    streamUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    previewUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
    mimeType: 'audio/mpeg',
    isFullTrack: true,
  },
  {
    id: 'demo_starlight_drive',
    title: 'Starlight Drive',
    artist: 'Kairo & The Echo',
    album: 'Nightfall FM',
    artwork: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=600&q=80',
    durationMs: 196000,
    sourceType: 'demo',
    streamUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    previewUrl: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
    mimeType: 'audio/mpeg',
    isFullTrack: true,
  },
];

export function normalizeServerUrl(url: string): string {
  const trimmed = (url || '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

export function toWebSocketUrl(serverUrl: string): string {
  const normalized = normalizeServerUrl(serverUrl);
  return normalized.replace(/^http/i, 'ws') + '/ws/jam';
}

export function rewriteTrackStreamUrl(track: Track, serverUrl: string): Track {
  const base = normalizeServerUrl(serverUrl);
  const rewrite = (u?: string | null) => {
    if (!u) return u;
    const match = u.match(/(\/api\/stream\/[a-zA-Z0-9_-]+)/);
    if (match) return `${base}${match[1]}`;
    return u;
  };
  return {
    ...track,
    streamUrl: rewrite(track.streamUrl),
    previewUrl: rewrite(track.previewUrl),
  };
}

export interface SearchApiResponse {
  mode: 'search' | 'url' | 'empty';
  detectedType?: string;
  results: Track[];
}

export async function checkServerHealth(serverUrl: string): Promise<{
  ok: boolean;
  ytdlpAvailable: boolean;
  activeRooms: number;
  lanAddresses: string[];
}> {
  const base = normalizeServerUrl(serverUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch(`${base}/health`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchOrResolveQuery(
  query: string,
  serverUrl: string
): Promise<SearchApiResponse> {
  const trimmed = query.trim();
  if (!trimmed) return { mode: 'empty', results: [] };

  const base = normalizeServerUrl(serverUrl);
  try {
    const res = await fetch(`${base}/api/search?q=${encodeURIComponent(trimmed)}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Server error (${res.status})`);
    }
    return {
      ...data,
      results: (data.results || []).map((t: Track) => rewriteTrackStreamUrl(t, base)),
    };
  } catch (err: any) {
    // If user entered a keyword (not a URL) and local server is offline, fallback directly to iTunes Search API
    if (!/^https?:\/\//i.test(trimmed)) {
      const itunesRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&media=music&entity=song&limit=15`
      );
      if (itunesRes.ok) {
        const itunesData = await itunesRes.json();
        const tracks: Track[] = (itunesData.results || [])
          .filter((item: any) => item.previewUrl)
          .map((item: any) => ({
            id: `itunes_${item.trackId}`,
            title: item.trackName,
            artist: item.artistName,
            album: item.collectionName,
            artwork: (item.artworkUrl100 || '').replace('100x100bb', '600x600bb'),
            durationMs: item.trackTimeMillis || 30000,
            previewDurationMs: 30000,
            sourceType: 'catalog' as const,
            sourceUrl: item.trackViewUrl || '',
            previewUrl: item.previewUrl,
            streamUrl: item.previewUrl,
            mimeType: 'audio/mp4',
            isFullTrack: false,
          }));
        return { mode: 'search', results: tracks };
      }
    }
    throw new Error(
      err?.message ||
      'Could not reach companion server. Start server/index.js and set its LAN URL in Settings.'
    );
  }
}

export async function resolveTrackStream(track: Track, serverUrl: string): Promise<Track> {
  if (track.localUri) return track;
  if (track.streamUrl) return rewriteTrackStreamUrl(track, serverUrl);
  if (!track.sourceUrl) {
    throw new Error('This track has no streamable URL.');
  }

  const base = normalizeServerUrl(serverUrl);
  const res = await fetch(`${base}/api/resolve?url=${encodeURIComponent(track.sourceUrl)}`);
  const data = await res.json();
  if (!res.ok || !data.track) {
    throw new Error(data.error || 'Failed to resolve playable audio stream.');
  }
  return rewriteTrackStreamUrl({ ...track, ...data.track }, base);
}
