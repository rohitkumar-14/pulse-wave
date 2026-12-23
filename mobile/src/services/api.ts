import { Track } from '../types/music';

export const DEFAULT_SERVER_URL = 'https://pulsewave-server-i31o.onrender.com';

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
  youtubeCookiesConfigured?: boolean;
  activeRooms: number;
  lanAddresses: string[];
}> {
  const base = normalizeServerUrl(serverUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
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
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${base}/api/search?q=${encodeURIComponent(trimmed)}`, {
      signal: controller.signal,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || `Server error (${res.status})`);
    }
    return {
      ...data,
      results: (data.results || []).map((t: Track) => rewriteTrackStreamUrl(t, base)),
    };
  } catch (err: any) {
    // If keyword search and server is unreachable/waking up, fallback directly to Audius full-track API
    if (!/^https?:\/\//i.test(trimmed)) {
      try {
        const audiusRes = await fetch(
          `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(trimmed)}&app_name=PulseWave`
        );
        if (audiusRes.ok) {
          const audiusJson = await audiusRes.json();
          const tracks: Track[] = (audiusJson.data || [])
            .filter((t: any) => t && t.id && t.is_streamable !== false && (t.duration || 0) > 0)
            .slice(0, 12)
            .map((t: any) => {
              const stream = `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=PulseWave`;
              return {
                id: `audius_${t.id}`,
                title: t.title || 'Audius Track',
                artist: t.user?.name || t.user?.handle || 'Audius Artist',
                artwork: t.artwork?.['480x480'] || t.artwork?.['150x150'] || '',
                durationMs: Math.round((t.duration || 0) * 1000),
                sourceType: 'audius' as const,
                sourceUrl: t.permalink ? `https://audius.co${t.permalink}` : stream,
                previewUrl: stream,
                streamUrl: stream,
                mimeType: 'audio/mpeg',
                isFullTrack: true,
              };
            });
          if (tracks.length > 0) {
            return { mode: 'search', results: tracks };
          }
        }
      } catch {
        // Ignore fallback failure and surface original server error
      }
    }
    if (err?.name === 'AbortError') {
      throw new Error(
        'Server timed out while waking up. Wait a few seconds and tap Find & Preview again.'
      );
    }
    throw new Error(
      err?.message ||
        'Could not reach companion server. Check your server URL in Settings.'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function resolveTrackStream(
  track: Track,
  serverUrl: string,
  forceRefresh = false
): Promise<Track> {
  if (track.localUri && !forceRefresh) return track;

  const base = normalizeServerUrl(serverUrl);

  // If this is an older 30-second catalog clip, resolve the full song from YouTube instead
  if (track.isFullTrack === false || track.sourceType === 'catalog') {
    const q = `${track.title} ${track.artist || ''}`.trim();
    const res = await fetch(`${base}/api/resolve-full?q=${encodeURIComponent(q)}`);
    const data = await res.json();
    if (!res.ok || !data.track) {
      throw new Error(data.error || 'Failed to resolve full song stream.');
    }
    return rewriteTrackStreamUrl(
      {
        ...track,
        ...data.track,
        id: track.id,
        isFullTrack: true,
      },
      base
    );
  }

  if (track.streamUrl && !forceRefresh) {
    return rewriteTrackStreamUrl(track, base);
  }

  if (!track.sourceUrl) {
    throw new Error('This track has no streamable URL.');
  }

  const res = await fetch(`${base}/api/resolve?url=${encodeURIComponent(track.sourceUrl)}`);
  const data = await res.json();
  if (!res.ok || !data.track) {
    throw new Error(data.error || 'Failed to resolve playable audio stream.');
  }
  return rewriteTrackStreamUrl({ ...track, ...data.track, isFullTrack: true }, base);
}
