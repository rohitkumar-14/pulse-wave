import { Track } from '../types/music';

export const DEFAULT_SERVER_URL = 'https://pulse-wave.onrender.com';
const RETIRED_SERVER_HOSTS = new Set(['pulsewave-server-i31o.onrender.com']);

export function normalizeServerUrl(url: string): string {
  const trimmed = (url || '').trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (RETIRED_SERVER_HOSTS.has(parsed.hostname.toLowerCase())) {
      return DEFAULT_SERVER_URL;
    }
  } catch {
    // Keep user-supplied string if URL parsing fails
  }
  return withProto.replace(/\/+$/, '');
}

async function parseJsonSafe(res: Response): Promise<any> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(`Server returned an empty response (HTTP ${res.status}).`);
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    if (res.status === 404 || /^not found$/i.test(trimmed)) {
      throw new Error(
        'Server endpoint returned 404 Not Found. Check your Server URL in Settings (should be https://pulse-wave.onrender.com) and redeploy your backend if needed.'
      );
    }
    const cleanSnippet = trimmed.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 140);
    throw new Error(`Server returned non-JSON response (HTTP ${res.status}): ${cleanSnippet}`);
  }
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

export interface TrendingSuggestion {
  id: string;
  title: string;
  artist: string;
  query: string;
  artwork?: string;
  region?: string;
  tag?: string;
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
    const data = await parseJsonSafe(res);
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    return data;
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
    const data = await parseJsonSafe(res);
    if (!res.ok) {
      throw new Error(data?.error || `Server error (${res.status})`);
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

export async function fetchTrendingSuggestions(
  serverUrl: string
): Promise<TrendingSuggestion[]> {
  const base = normalizeServerUrl(serverUrl);
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(`${base}/api/trending`, { signal: controller.signal });
      if (res.ok) {
        const data = await parseJsonSafe(res);
        if (Array.isArray(data?.items) && data.items.length > 0) {
          return data.items;
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Fall back directly to public India/Global Top Songs feeds below
  }

  try {
    const [inRes, usRes] = await Promise.all([
      fetch('https://rss.marketingtools.apple.com/api/v2/in/music/most-played/20/songs.json'),
      fetch('https://rss.marketingtools.apple.com/api/v2/us/music/most-played/10/songs.json'),
    ]);
    const parseChart = async (res: Response, region: string, tag: string) => {
      if (!res.ok) return [] as TrendingSuggestion[];
      const json = await res.json();
      const rows = Array.isArray(json?.feed?.results) ? json.feed.results : [];
      return rows
        .filter((x: any) => x?.name)
        .map((x: any) => {
          const title = String(x.name)
            .replace(/\s*\(From\s+"[^"]+"\)/gi, '')
            .trim();
          const artist = String(x.artistName || '').trim();
          return {
            id: `direct_${region}_${x.id || title}`,
            title,
            artist,
            query: `${title} ${artist}`.trim(),
            artwork: x.artworkUrl100 || '',
            region,
            tag,
          };
        });
    };
    const [inList, usList] = await Promise.all([
      parseChart(inRes, 'IN', 'India Top'),
      parseChart(usRes, 'US', 'Global Hit'),
    ]);
    const merged: TrendingSuggestion[] = [];
    const seen = new Set<string>();
    for (const item of [...inList, ...usList]) {
      if (!item) continue;
      const key = item.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
    if (merged.length > 0) return merged.slice(0, 24);
  } catch {
    // Fall back to curated trending seeds
  }

  return [
    { id: 'f1', title: 'Ashke', artist: 'Karan Aujla & MXRCI', query: 'Ashke Karan Aujla', region: 'IN', tag: 'India Top' },
    { id: 'f2', title: 'Straight Up', artist: 'Karan Aujla & MXRCI', query: 'Straight Up Karan Aujla', region: 'IN', tag: 'Trending' },
    { id: 'f3', title: 'Tu Mil Jaaye', artist: 'Arijit Singh & Ed Sheeran', query: 'Tu Mil Jaaye Arijit Singh', region: 'IN', tag: 'Bollywood' },
    { id: 'f4', title: 'Gehra Hua', artist: 'Arijit Singh', query: 'Gehra Hua Arijit Singh', region: 'IN', tag: 'Reels Vibe' },
    { id: 'f5', title: 'Luxury', artist: 'Cheema Y & Gur Sidhu', query: 'Luxury Cheema Y', region: 'IN', tag: 'Punjabi' },
    { id: 'f6', title: 'Aeroplane', artist: 'Paal Dabba', query: 'Aeroplane Paal Dabba', region: 'IN', tag: 'Reels Viral' },
    { id: 'f7', title: 'Antidote', artist: 'Karan Aujla', query: 'Antidote Karan Aujla', region: 'IN', tag: 'Reels Hit' },
    { id: 'f8', title: 'Die With A Smile', artist: 'Lady Gaga & Bruno Mars', query: 'Die With A Smile', region: 'GLOBAL', tag: 'Global Hit' },
  ];
}

export async function fetchSearchSuggestions(
  query: string,
  serverUrl: string
): Promise<string[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2 || /^https?:\/\//i.test(trimmed)) return [];
  const base = normalizeServerUrl(serverUrl);

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(`${base}/api/suggest?q=${encodeURIComponent(trimmed)}`, {
        signal: controller.signal,
      });
      if (res.ok) {
        const data = await parseJsonSafe(res);
        if (Array.isArray(data?.suggestions) && data.suggestions.length > 0) {
          return data.suggestions;
        }
      }
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // Fall back to direct YouTube autocomplete suggestions
  }

  try {
    const ytSuggestUrl = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(trimmed)}`;
    const res = await fetch(ytSuggestUrl);
    if (!res.ok) return [];
    const data = await res.json();
    const list = Array.isArray(data?.[1]) ? data[1] : [];
    return list.filter((s: any) => typeof s === 'string' && s.trim().length > 0).slice(0, 8);
  } catch {
    return [];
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
    const data = await parseJsonSafe(res);
    if (!res.ok || !data?.track) {
      throw new Error(data?.error || 'Failed to resolve full song stream.');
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
  const data = await parseJsonSafe(res);
  if (!res.ok || !data?.track) {
    throw new Error(data?.error || 'Failed to resolve playable audio stream.');
  }
  return rewriteTrackStreamUrl({ ...track, ...data.track, isFullTrack: true }, base);
}
