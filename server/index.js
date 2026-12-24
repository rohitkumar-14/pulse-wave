const http = require('http');
const os = require('os');
const { Readable } = require('stream');
const express = require('express');
const cors = require('cors');
const { WebSocketServer } = require('ws');
const {
  checkYtdlpAvailable,
  isCookiesConfigured,
  searchOrResolve,
  resolveUrlToTrack,
  resolveFullByQuery,
  getStreamEntry,
  getTrendingSuggestions,
  getSearchSuggestions,
} = require('./resolver');
const { JamRoomManager } = require('./jamRooms');

const PORT = Number(process.env.PORT || 4000);
const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json());

const jamManager = new JamRoomManager();
let ytdlpAvailable = false;

function getBaseUrl(req) {
  const host = req.get('host') || `localhost:${PORT}`;
  const proto = req.protocol || 'http';
  return `${proto}://${host}`;
}

function getLanAddresses() {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push(net.address);
      }
    }
  }
  return addresses;
}

app.get('/health', async (_req, res) => {
  res.json({
    ok: true,
    service: 'pulsewave-server',
    ytdlpAvailable,
    youtubeCookiesConfigured: isCookiesConfigured(),
    activeRooms: jamManager.getActiveRoomCount(),
    lanAddresses: getLanAddresses(),
    port: PORT,
  });
});

app.get('/api/trending', async (_req, res) => {
  try {
    const items = await getTrendingSuggestions();
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to fetch trending songs' });
  }
});

app.get('/api/suggest', async (req, res) => {
  const q = (req.query.q || '').toString().trim();
  if (!q) {
    return res.json({ suggestions: [] });
  }
  try {
    const suggestions = await getSearchSuggestions(q);
    res.json({ suggestions });
  } catch {
    res.json({ suggestions: [] });
  }
});

app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').toString().trim();
  if (!q) {
    return res.json({ mode: 'empty', results: [] });
  }
  try {
    const baseUrl = getBaseUrl(req);
    const data = await searchOrResolve(q, baseUrl);
    res.json(data);
  } catch (err) {
    res.status(400).json({
      error: err.message || 'Search or link resolution failed',
    });
  }
});

app.get('/api/resolve', async (req, res) => {
  const url = (req.query.url || '').toString().trim();
  if (!url) {
    return res.status(400).json({ error: 'Missing ?url= parameter' });
  }
  try {
    const baseUrl = getBaseUrl(req);
    const track = await resolveUrlToTrack(url, baseUrl);
    res.json({ track });
  } catch (err) {
    res.status(400).json({
      error: err.message || 'Failed to resolve media link',
    });
  }
});

app.get('/api/resolve-full', async (req, res) => {
  const q = (req.query.q || '').toString().trim();
  if (!q) {
    return res.status(400).json({ error: 'Missing ?q= parameter' });
  }
  try {
    const baseUrl = getBaseUrl(req);
    const track = await resolveFullByQuery(q, baseUrl);
    res.json({ track });
  } catch (err) {
    res.status(400).json({
      error: err.message || 'Failed to resolve full track',
    });
  }
});

app.get('/api/stream/:streamId', async (req, res) => {
  const entry = getStreamEntry(req.params.streamId);
  if (!entry) {
    return res.status(404).json({ error: 'Stream link expired or not found. Please search/resolve again.' });
  }

  try {
    const upstreamHeaders = {
      ...(entry.headers || {}),
    };
    if (req.headers.range) {
      upstreamHeaders.Range = req.headers.range;
    }

    const upstream = await fetch(entry.upstreamUrl, {
      headers: upstreamHeaders,
      redirect: 'follow',
    });

    if (!upstream.ok && upstream.status !== 206) {
      return res.status(upstream.status).json({
        error: `Upstream media server responded with ${upstream.status}`,
      });
    }

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') || entry.mimeType || 'audio/mp4');
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

    const contentLength = upstream.headers.get('content-length');
    if (contentLength) res.setHeader('Content-Length', contentLength);

    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (upstream.body) {
      const nodeStream = Readable.fromWeb(upstream.body);
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      });
      nodeStream.pipe(res);
    } else {
      res.end();
    }
  } catch (err) {
    if (!res.headersSent) {
      res.status(502).json({ error: `Streaming proxy failed: ${err.message}` });
    } else {
      res.end();
    }
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws/jam' });

wss.on('connection', (ws) => {
  jamManager.attachClient(ws);
});

server.listen(PORT, '0.0.0.0', async () => {
  ytdlpAvailable = await checkYtdlpAvailable();
  const lans = getLanAddresses();
  console.log(`\nPulseWave companion server running on http://0.0.0.0:${PORT}`);
  console.log(`WebSocket Listen Together endpoint: ws://0.0.0.0:${PORT}/ws/jam`);
  if (lans.length > 0) {
    console.log(`LAN URL(s) for physical phone: ${lans.map((ip) => `http://${ip}:${PORT}`).join(', ')}`);
  }
  console.log(`yt-dlp available: ${ytdlpAvailable ? 'YES (YouTube + Instagram Reels full support)' : 'NO (using ytdl-core + iTunes fallback)'}\n`);
});
