const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const yts = require('yt-search');
const ytdl = require('@distube/ytdl-core');

const STREAM_TTL_MS = 30 * 60 * 1000; // 30 minutes
const streamCache = new Map(); // streamId -> { upstreamUrl, headers, mimeType, title, artist, artwork, durationMs, sourceUrl, createdAt }
const urlToStreamId = new Map(); // normalizedUrl -> streamId

function getCookiesFilePath() {
  const localCookies = path.join(__dirname, 'cookies.txt');
  if (fs.existsSync(localCookies)) return localCookies;

  const tmpCookies = path.join(os.tmpdir(), 'pulsewave_yt_cookies.txt');
  if (process.env.YTDLP_COOKIES_BASE64) {
    try {
      const decoded = Buffer.from(process.env.YTDLP_COOKIES_BASE64, 'base64').toString('utf8');
      fs.writeFileSync(tmpCookies, decoded, 'utf8');
      return tmpCookies;
    } catch {
      return null;
    }
  }
  if (process.env.YTDLP_COOKIES) {
    try {
      fs.writeFileSync(tmpCookies, process.env.YTDLP_COOKIES, 'utf8');
      return tmpCookies;
    } catch {
      return null;
    }
  }
  return null;
}

function getYtdlpExecutable() {
  const venvWin = path.join(__dirname, '.venv', 'Scripts', 'yt-dlp.exe');
  const venvUnix = path.join(__dirname, '.venv', 'bin', 'yt-dlp');
  if (fs.existsSync(venvWin)) return { cmd: venvWin, prefixArgs: [] };
  if (fs.existsSync(venvUnix)) return { cmd: venvUnix, prefixArgs: [] };
  return { cmd: 'yt-dlp', prefixArgs: [] };
}

function execFileAsync(cmd, args, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout: timeoutMs, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        err.stderr = stderr;
        return reject(err);
      }
      resolve({ stdout, stderr });
    });
  });
}

async function checkYtdlpAvailable() {
  const exe = getYtdlpExecutable();
  try {
    await execFileAsync(exe.cmd, [...exe.prefixArgs, '--version'], 5000);
    return true;
  } catch {
    try {
      await execFileAsync('python', ['-m', 'yt_dlp', '--version'], 5000);
      return true;
    } catch {
      return false;
    }
  }
}

async function runYtdlpJson(targetUrl, extraArgs = []) {
  const cookiesPath = getCookiesFilePath();
  const cookieArgs = cookiesPath ? ['--cookies', cookiesPath] : [];
  const args = [
    '--dump-single-json',
    '--no-playlist',
    '--no-warnings',
    '-f',
    'bestaudio[ext=m4a][protocol!*=m3u8]/bestaudio[ext=mp4][protocol!*=m3u8]/bestaudio[protocol!*=m3u8]/best[ext=mp4][protocol!*=m3u8]/bestaudio/best',
    ...cookieArgs,
    ...extraArgs,
    targetUrl,
  ];

  const exe = getYtdlpExecutable();
  try {
    const { stdout } = await execFileAsync(exe.cmd, [...exe.prefixArgs, ...args], 30000);
    return JSON.parse(stdout);
  } catch (err) {
    if (err.code === 'ENOENT') {
      const { stdout } = await execFileAsync('python', ['-m', 'yt_dlp', ...args], 30000);
      return JSON.parse(stdout);
    }
    throw err;
  }
}

function detectInputType(input) {
  const trimmed = (input || '').trim();
  if (!trimmed) return { type: 'empty', url: '' };

  if (/^https?:\/\//i.test(trimmed)) {
    if (/(?:youtube\.com|youtu\.be|music\.youtube\.com)/i.test(trimmed)) {
      return { type: 'youtube', url: trimmed };
    }
    if (/(?:instagram\.com|instagr\.am)\/(?:reel|reels|p|tv)\//i.test(trimmed) || /instagram\.com/i.test(trimmed)) {
      return { type: 'reels', url: trimmed };
    }
    if (/\.(mp3|m4a|aac|wav|ogg|flac)(\?.*)?$/i.test(trimmed)) {
      return { type: 'direct_audio', url: trimmed };
    }
    return { type: 'url', url: trimmed };
  }

  return { type: 'keyword', query: trimmed };
}

function parseDurationToMs(durStr) {
  if (!durStr || typeof durStr !== 'string') return 0;
  const parts = durStr.split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
  if (parts.length === 3) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  return 0;
}

function createStreamEntry(data) {
  const now = Date.now();
  // Cleanup expired entries occasionally
  for (const [key, val] of streamCache.entries()) {
    if (now - val.createdAt > STREAM_TTL_MS) {
      streamCache.delete(key);
    }
  }

  const streamId = crypto.randomBytes(10).toString('hex');
  streamCache.set(streamId, {
    ...data,
    createdAt: now,
  });
  if (data.sourceUrl) {
    urlToStreamId.set(data.sourceUrl, streamId);
  }
  return streamId;
}

function getStreamEntry(streamId) {
  const entry = streamCache.get(streamId);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > STREAM_TTL_MS) {
    streamCache.delete(streamId);
    return null;
  }
  return entry;
}

async function resolveWithYtdlCore(url) {
  const info = await ytdl.getInfo(url);
  const formats = ytdl.filterFormats(info.formats, 'audioonly');
  // Prefer m4a / mp4 audio because expo-av on both iOS and Android plays m4a natively
  const m4aFormats = formats.filter(
    (f) => (f.container === 'mp4' || f.container === 'm4a' || (f.mimeType && f.mimeType.includes('audio/mp4')))
  );
  const chosen =
    m4aFormats.sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0))[0] ||
    formats.sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0))[0];

  if (!chosen || !chosen.url) {
    throw new Error('No playable audio stream found via ytdl-core');
  }

  const details = info.videoDetails;
  const thumbs = details.thumbnails || [];
  const artwork = thumbs.length ? thumbs[thumbs.length - 1].url : '';

  return {
    id: `yt_${details.videoId}`,
    title: details.title || 'YouTube Audio',
    artist: details.author?.name || 'YouTube Creator',
    artwork,
    durationMs: Number(details.lengthSeconds || 0) * 1000,
    sourceType: 'youtube',
    sourceUrl: url,
    upstreamUrl: chosen.url,
    mimeType: chosen.container === 'webm' ? 'audio/webm' : 'audio/mp4',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
    },
  };
}

async function resolveInstagramFallback(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      Accept: 'text/html,application/xhtml+xml',
    },
  });

  if (!response.ok) {
    throw new Error(`Instagram returned HTTP ${response.status}`);
  }

  const html = await response.text();
  const extractMeta = (prop) => {
    const regex = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, 'i');
    const altRegex = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, 'i');
    const match = html.match(regex) || html.match(altRegex);
    return match ? match[1].replace(/&amp;/g, '&') : '';
  };

  const videoUrl = extractMeta('og:video:secure_url') || extractMeta('og:video') || extractMeta('og:audio');
  const title = extractMeta('og:title') || 'Instagram Reel Audio';
  const artwork = extractMeta('og:image');

  if (!videoUrl) {
    throw new Error(
      'Instagram Reels extraction requires yt-dlp on the companion server (or public embed stream). Install yt-dlp in server/.venv or system PATH.'
    );
  }

  return {
    id: `ig_${crypto.createHash('md5').update(url).digest('hex').slice(0, 10)}`,
    title: title.replace(/\s+on Instagram.*$/i, '').trim() || 'Instagram Reel Audio',
    artist: 'Instagram Reels',
    artwork,
    durationMs: 30000,
    sourceType: 'reels',
    sourceUrl: url,
    upstreamUrl: videoUrl,
    mimeType: 'video/mp4',
    headers: {
      'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
    },
  };
}

async function resolveUrlToTrack(rawUrl, baseUrl) {
  const detected = detectInputType(rawUrl);

  const cachedId = urlToStreamId.get(rawUrl);
  if (cachedId && getStreamEntry(cachedId)) {
    const cached = getStreamEntry(cachedId);
    return {
      id: cached.id,
      title: cached.title,
      artist: cached.artist,
      artwork: cached.artwork,
      durationMs: cached.durationMs,
      sourceType: cached.sourceType,
      sourceUrl: cached.sourceUrl,
      streamUrl: `${baseUrl}/api/stream/${cachedId}`,
      previewUrl: `${baseUrl}/api/stream/${cachedId}`,
      mimeType: cached.mimeType,
      isFullTrack: true,
    };
  }

  if (detected.type === 'direct_audio') {
    const id = `url_${crypto.createHash('md5').update(rawUrl).digest('hex').slice(0, 10)}`;
    const filename = rawUrl.split('/').pop().split('?')[0] || 'Audio Track';
    const streamId = createStreamEntry({
      id,
      title: decodeURIComponent(filename).replace(/\.(mp3|m4a|aac|wav|ogg|flac)$/i, ''),
      artist: 'Direct Stream',
      artwork: '',
      durationMs: 0,
      sourceType: 'direct',
      sourceUrl: rawUrl,
      upstreamUrl: rawUrl,
      mimeType: rawUrl.includes('.mp3') ? 'audio/mpeg' : 'audio/mp4',
      headers: {},
    });
    return {
      id,
      title: decodeURIComponent(filename).replace(/\.(mp3|m4a|aac|wav|ogg|flac)$/i, ''),
      artist: 'Direct Audio URL',
      artwork: '',
      durationMs: 0,
      sourceType: 'direct',
      sourceUrl: rawUrl,
      streamUrl: `${baseUrl}/api/stream/${streamId}`,
      previewUrl: `${baseUrl}/api/stream/${streamId}`,
      mimeType: rawUrl.includes('.mp3') ? 'audio/mpeg' : 'audio/mp4',
      isFullTrack: true,
    };
  }

  let resolved = null;
  let ytdlpErr = null;

  try {
    const info = await runYtdlpJson(rawUrl);
    const chosenUrl = info.url || (Array.isArray(info.requested_formats) && info.requested_formats[0]?.url);
    if (chosenUrl) {
      resolved = {
        id: `${detected.type === 'reels' ? 'ig' : 'yt'}_${info.id || crypto.randomBytes(5).toString('hex')}`,
        title: info.track || info.title || 'Resolved Audio',
        artist: info.artist || info.uploader || info.channel || (detected.type === 'reels' ? 'Instagram Reels' : 'YouTube'),
        artwork: info.thumbnail || '',
        durationMs: Math.round((info.duration || 0) * 1000),
        sourceType: detected.type === 'reels' ? 'reels' : 'youtube',
        sourceUrl: rawUrl,
        upstreamUrl: chosenUrl,
        mimeType: info.ext === 'mp3' ? 'audio/mpeg' : info.ext === 'webm' ? 'audio/webm' : 'audio/mp4',
        headers: info.http_headers || {},
      };
    }
  } catch (err) {
    ytdlpErr = err;
  }

  if (!resolved && detected.type === 'youtube') {
    try {
      resolved = await resolveWithYtdlCore(rawUrl);
    } catch (ytdlErr) {
      const rawErrText = `${ytdlpErr?.stderr || ytdlpErr?.message || ''} ${ytdlErr?.message || ''}`;
      if (/not a bot|429|sign in/i.test(rawErrText)) {
        throw new Error(
          'YouTube blocked this cloud server IP (rate-limit / sign-in check). Use the Audius full-track results in search, add YTDLP_COOKIES_BASE64 in Render env vars, or run the server on your own PC Wi-Fi.'
        );
      }
      const msg = ytdlpErr ? `yt-dlp: ${ytdlpErr.message}; ytdl-core: ${ytdlErr.message}` : ytdlErr.message;
      throw new Error(`Could not resolve YouTube audio: ${msg}`);
    }
  }

  if (!resolved && detected.type === 'reels') {
    resolved = await resolveInstagramFallback(rawUrl);
  }

  if (!resolved) {
    throw new Error(ytdlpErr ? ytdlpErr.message : 'Unsupported URL or no audio stream available');
  }

  const streamId = createStreamEntry(resolved);
  return {
    id: resolved.id,
    title: resolved.title,
    artist: resolved.artist,
    artwork: resolved.artwork,
    durationMs: resolved.durationMs,
    sourceType: resolved.sourceType,
    sourceUrl: resolved.sourceUrl,
    streamUrl: `${baseUrl}/api/stream/${streamId}`,
    previewUrl: `${baseUrl}/api/stream/${streamId}`,
    mimeType: resolved.mimeType,
    isFullTrack: true,
  };
}

async function searchYouTubeViaYtdlp(query) {
  const args = [
    '--flat-playlist',
    '--dump-single-json',
    '--no-warnings',
    `ytsearch10:${query}`,
  ];
  const exe = getYtdlpExecutable();
  try {
    let stdout;
    try {
      ({ stdout } = await execFileAsync(exe.cmd, [...exe.prefixArgs, ...args], 15000));
    } catch (err) {
      if (err.code === 'ENOENT') {
        ({ stdout } = await execFileAsync('python', ['-m', 'yt_dlp', ...args], 15000));
      } else {
        throw err;
      }
    }
    const parsed = JSON.parse(stdout);
    const entries = Array.isArray(parsed.entries) ? parsed.entries : [];
    return entries
      .filter((v) => v && v.id)
      .map((v) => ({
        id: `yt_${v.id}`,
        title: v.title || 'YouTube Track',
        artist: v.uploader || v.channel || 'YouTube',
        artwork:
          v.thumbnail ||
          (Array.isArray(v.thumbnails) && v.thumbnails[v.thumbnails.length - 1]?.url) ||
          `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        durationMs: Math.round((v.duration || 0) * 1000),
        sourceType: 'youtube',
        sourceUrl: v.url || `https://www.youtube.com/watch?v=${v.id}`,
        previewUrl: null,
        streamUrl: null,
        mimeType: 'audio/mp4',
        isFullTrack: true,
      }));
  } catch {
    return [];
  }
}

async function searchYouTube(query) {
  try {
    const result = await Promise.race([
      yts(query),
      new Promise((_, reject) => setTimeout(() => reject(new Error('YouTube search timeout')), 9000)),
    ]);
    const videos = (result.videos || []).filter((v) => v && v.videoId).slice(0, 12);
    if (videos.length > 0) {
      return videos.map((v) => ({
        id: `yt_${v.videoId}`,
        title: v.title,
        artist: v.author?.name || 'YouTube',
        artwork: v.thumbnail || v.image || '',
        durationMs: (v.seconds || 0) * 1000 || parseDurationToMs(v.timestamp),
        sourceType: 'youtube',
        sourceUrl: v.url,
        previewUrl: null, // Resolved on demand via /api/resolve
        streamUrl: null,
        mimeType: 'audio/mp4',
        isFullTrack: true,
      }));
    }
  } catch {
    // Fall back to yt-dlp ytsearch below
  }

  return searchYouTubeViaYtdlp(query);
}

async function searchAudius(query) {
  try {
    const url = `https://api.audius.co/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=PulseWave`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json.data) ? json.data : [];
    return list
      .filter((t) => t && t.id && t.is_streamable !== false && (t.duration || 0) > 0)
      .slice(0, 10)
      .map((t) => {
        const stream = `https://api.audius.co/v1/tracks/${t.id}/stream?app_name=PulseWave`;
        return {
          id: `audius_${t.id}`,
          title: t.title || 'Audius Track',
          artist: t.user?.name || t.user?.handle || 'Audius Artist',
          artwork: t.artwork?.['480x480'] || t.artwork?.['150x150'] || '',
          durationMs: Math.round((t.duration || 0) * 1000),
          sourceType: 'audius',
          sourceUrl: t.permalink ? `https://audius.co${t.permalink}` : stream,
          previewUrl: stream,
          streamUrl: stream,
          mimeType: 'audio/mpeg',
          isFullTrack: true,
        };
      });
  } catch {
    return [];
  }
}

async function searchOrResolve(query, baseUrl) {
  const detected = detectInputType(query);

  if (detected.type === 'empty') {
    return { mode: 'empty', results: [] };
  }

  if (detected.type !== 'keyword') {
    const track = await resolveUrlToTrack(detected.url, baseUrl);
    return { mode: 'url', detectedType: detected.type, results: [track] };
  }

  const [audiusResults, ytResults] = await Promise.all([
    searchAudius(detected.query),
    searchYouTube(detected.query),
  ]);

  // Put instant-streaming full-length Audius tracks first so cloud deployments always play & download cleanly,
  // followed by YouTube results (for local/cookie-authenticated playback).
  const results = [...audiusResults, ...ytResults];

  return {
    mode: 'search',
    query: detected.query,
    results,
  };
}

async function resolveFullByQuery(query, baseUrl) {
  const audiusResults = await searchAudius(query);
  if (audiusResults.length > 0) {
    return audiusResults[0];
  }
  const ytResults = await searchYouTube(query);
  if (!ytResults.length || !ytResults[0].sourceUrl) {
    throw new Error(`No full track found for "${query}"`);
  }
  return resolveUrlToTrack(ytResults[0].sourceUrl, baseUrl);
}

module.exports = {
  checkYtdlpAvailable,
  detectInputType,
  searchOrResolve,
  resolveUrlToTrack,
  resolveFullByQuery,
  getStreamEntry,
};
