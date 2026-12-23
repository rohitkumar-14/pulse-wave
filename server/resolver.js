const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const STREAM_TTL_MS = 30 * 60 * 1000; // 30 minutes
const streamCache = new Map(); // streamId -> { upstreamUrl, headers, mimeType, title, artist, artwork, durationMs, sourceUrl, createdAt }
const urlToStreamId = new Map(); // normalizedUrl -> streamId

function getCookiesFilePath() {
  const localCookies = path.join(__dirname, 'cookies.txt');
  if (fs.existsSync(localCookies)) return localCookies;

  const tmpCookies = path.join(os.tmpdir(), 'pulsewave_cookies.txt');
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

function parseDurationToMs(val) {
  if (!val) return 0;
  if (typeof val === 'number' && !Number.isNaN(val)) {
    return Math.round(val * 1000);
  }
  const str = String(val).trim();
  if (/^\d+(\.\d+)?$/.test(str)) {
    return Math.round(parseFloat(str) * 1000);
  }
  const parts = str.split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 2) return (parts[0] * 60 + parts[1]) * 1000;
  if (parts.length === 3) return (parts[0] * 3600 + parts[1] * 60 + parts[2]) * 1000;
  return 0;
}

function createStreamEntry(data) {
  const now = Date.now();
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
      'Could not extract audio from this Instagram Reel. Public Reels may require server cookies (YTDLP_COOKIES_BASE64) when hosted on a cloud IP.'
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

  if (detected.type === 'youtube') {
    throw new Error(
      'YouTube has been disabled. Search by song name (Audius & Internet Archive) or paste an Instagram Reels or direct MP3/M4A link.'
    );
  }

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
        id: `${detected.type === 'reels' ? 'ig' : 'url'}_${info.id || crypto.randomBytes(5).toString('hex')}`,
        title: info.track || info.title || 'Resolved Audio',
        artist: info.artist || info.uploader || info.channel || (detected.type === 'reels' ? 'Instagram Reels' : 'Audio Stream'),
        artwork: info.thumbnail || '',
        durationMs: Math.round((info.duration || 0) * 1000),
        sourceType: detected.type === 'reels' ? 'reels' : 'direct',
        sourceUrl: rawUrl,
        upstreamUrl: chosenUrl,
        mimeType: info.ext === 'mp3' ? 'audio/mpeg' : info.ext === 'webm' ? 'audio/webm' : 'audio/mp4',
        headers: info.http_headers || {},
      };
    }
  } catch (err) {
    ytdlpErr = err;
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

async function searchArchiveOrg(query) {
  try {
    const terms = query
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[^\w]/g, ''))
      .filter(Boolean);
    if (!terms.length) return [];

    const queryExpr =
      terms.map((w) => `(title:${w} OR creator:${w} OR subject:${w})`).join(' AND ') +
      ' AND mediatype:(audio) AND format:(MP3)';

    const searchUrl =
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(queryExpr)}` +
      '&fl[]=identifier,title,creator&rows=8&output=json';

    const res = await fetch(searchUrl, { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = await res.json();
    const docs = Array.isArray(data.response?.docs) ? data.response.docs : [];

    const resolved = await Promise.all(
      docs.slice(0, 6).map(async (doc) => {
        try {
          const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`, {
            signal: AbortSignal.timeout(5000),
          });
          if (!metaRes.ok) return null;
          const meta = await metaRes.json();
          const files = Array.isArray(meta.files) ? meta.files : [];
          // Prefer MP3 files under 80 MB so we pick songs rather than huge multi-hour zip/archive dumps
          const mp3 =
            files.find(
              (f) =>
                f.name &&
                f.name.toLowerCase().endsWith('.mp3') &&
                Number(f.size || 0) > 10000 &&
                Number(f.size || 0) < 80 * 1024 * 1024
            ) ||
            files.find((f) => f.name && f.name.toLowerCase().endsWith('.mp3') && Number(f.size || 0) > 10000);

          if (!mp3) return null;

          const stream = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(mp3.name).replace(/%2F/g, '/')}`;
          const rawTitle = Array.isArray(doc.title) ? doc.title[0] : doc.title;
          const rawCreator = Array.isArray(doc.creator) ? doc.creator[0] : doc.creator;

          return {
            id: `archive_${doc.identifier}`,
            title: rawTitle || mp3.title || doc.identifier,
            artist: rawCreator || mp3.artist || 'Internet Archive',
            artwork: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
            durationMs: parseDurationToMs(mp3.length),
            sourceType: 'archive',
            sourceUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
            previewUrl: stream,
            streamUrl: stream,
            mimeType: 'audio/mpeg',
            isFullTrack: true,
          };
        } catch {
          return null;
        }
      })
    );

    return resolved.filter(Boolean);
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

  const [audiusResults, archiveResults] = await Promise.all([
    searchAudius(detected.query),
    searchArchiveOrg(detected.query),
  ]);

  // Interleave Audius and Internet Archive full-track MP3s
  const results = [];
  const maxLen = Math.max(audiusResults.length, archiveResults.length);
  for (let i = 0; i < maxLen; i++) {
    if (audiusResults[i]) results.push(audiusResults[i]);
    if (archiveResults[i]) results.push(archiveResults[i]);
  }

  return {
    mode: 'search',
    query: detected.query,
    results,
  };
}

async function resolveFullByQuery(query) {
  const [audiusResults, archiveResults] = await Promise.all([
    searchAudius(query),
    searchArchiveOrg(query),
  ]);
  const best = audiusResults[0] || archiveResults[0];
  if (!best) {
    throw new Error(`No full track found for "${query}"`);
  }
  return best;
}

module.exports = {
  checkYtdlpAvailable,
  detectInputType,
  searchOrResolve,
  resolveUrlToTrack,
  resolveFullByQuery,
  getStreamEntry,
};
