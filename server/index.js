'use strict';

const express = require('express');
const { rateLimit } = require('express-rate-limit');
const fs = require('fs');
const path = require('path');

const DEFAULT_PORT = process.env.PORT || 3001;

// Sanitise a path segment to prevent directory traversal in board filenames.
function safe(s) {
  return String(s).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
}

// Block path traversal on /teams before express.static resolves a file.
// Covers raw and percent-encoded ".." segments and null bytes.
function rejectUnsafeTeamPath(req, res, next) {
  const raw = String(req.path || '');
  if (raw.includes('\0') || raw.includes('%00')) {
    return res.status(400).json({ error: 'Bad request' });
  }
  let decoded;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return res.status(400).json({ error: 'Bad request' });
  }
  if (decoded.includes('\0') || decoded.split(/[/\\]/).includes('..')) {
    return res.status(400).json({ error: 'Bad request' });
  }
  next();
}

function createApp(options = {}) {
  const app = express();
  const dataDir = options.dataDir || process.env.BOARD_DATA_DIR || path.join(__dirname, 'data');
  const rateLimitMax = options.rateLimitMax != null
    ? Number(options.rateLimitMax)
    : (Number(process.env.RATE_LIMIT_MAX) || 300);
  const rateLimitWindowMs = options.rateLimitWindowMs != null
    ? Number(options.rateLimitWindowMs)
    : (Number(process.env.RATE_LIMIT_WINDOW_MS) || 60 * 1000);

  // CORS — allow the Vite dev server and any local origin
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  // Filesystem routes (board JSON, sample teams, built SPA) share one budget per IP.
  const filesystemLimiter = rateLimit({
    windowMs: rateLimitWindowMs,
    limit: rateLimitMax,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
  });

  function boardFile(team, project) {
    return path.join(dataDir, `${safe(team)}_${safe(project)}.json`);
  }

  function validateParams(req, res) {
    const { team, project } = req.query;
    if (!team || !project) {
      res.status(400).json({ error: 'team and project query params are required' });
      return null;
    }
    return { team, project };
  }

  const EMPTY_BOARD = () => ({ cards: [], intervals: [], timelines: [] });

  // GET /board?team=X&project=Y
  app.get('/board', filesystemLimiter, (req, res) => {
    const params = validateParams(req, res);
    if (!params) return;

    const file = boardFile(params.team, params.project);
    if (!fs.existsSync(file)) return res.json(EMPTY_BOARD());

    try {
      res.json(JSON.parse(fs.readFileSync(file, 'utf8')));
    } catch {
      res.status(500).json({ error: 'Failed to read board data' });
    }
  });

  // POST /board?team=X&project=Y
  app.post('/board', filesystemLimiter, (req, res) => {
    const params = validateParams(req, res);
    if (!params) return;

    const { cards, intervals, timelines } = req.body || {};
    if (!Array.isArray(cards) || !Array.isArray(intervals) || !Array.isArray(timelines)) {
      return res.status(400).json({ error: 'Body must contain cards, intervals, and timelines arrays' });
    }

    const file = boardFile(params.team, params.project);
    try {
      fs.writeFileSync(file, JSON.stringify({ cards, intervals, timelines }, null, 2));
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to save board data' });
    }
  });

  // Serve sample teams/ data (json + csv) for the legacy GetData paths.
  // Prefers dist/teams (after `npm run build`), falls back to test/teams for local self-host without build.
  // express.static rejects paths that escape the root (including encoded ../ and null bytes).
  const distTeams = path.join(__dirname, '../dist/teams');
  const testTeams = path.join(process.cwd(), 'test/teams');
  const teamStatic = { index: false, fallthrough: true, dotfiles: 'deny' };
  app.use('/teams', filesystemLimiter, rejectUnsafeTeamPath);
  app.use('/teams', express.static(distTeams, teamStatic));
  app.use('/teams', express.static(testTeams, teamStatic));

  // Serve the built static SPA (dist/) + API on the *same port* for easy self-host.
  // Place *after* API routes so /board etc are handled by the API handlers above.
  // SPA fallback serves index.html for client-side routes.
  // options.distPath lets tests mount a fixture without a production build.
  const distPath = options.distPath
    ? path.resolve(options.distPath)
    : path.join(__dirname, '../dist');
  if (fs.existsSync(distPath)) {
    app.use(filesystemLimiter);
    app.use(express.static(distPath, { index: false }));
    // Express 5 (path-to-regexp v8) rejects a bare "*": PathError "Missing parameter
    // name". "{*splat}" is optional, so this matches both "/" and nested client
    // routes. "/*splat" would skip "/".
    app.get('/{*splat}', (req, res) => {
      // Don't catch API paths
      if (req.path.startsWith('/board') || req.path.startsWith('/teams')) {
        return res.status(404).json({ error: 'Not found' });
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

  return app;
}

const app = createApp();

if (require.main === module) {
  const port = DEFAULT_PORT;
  const dataDir = process.env.BOARD_DATA_DIR || path.join(__dirname, 'data');
  const distPath = path.join(__dirname, '../dist');
  // Express 5 passes listen failures (EADDRINUSE, etc.) to this callback
  // instead of throwing. Re-throw so a failed boot does not log success.
  app.listen(port, (error) => {
    if (error) throw error;
    console.log(`ScrumChartBoard server listening on http://localhost:${port}`);
    console.log(`Data directory: ${dataDir}`);
    if (fs.existsSync(distPath)) {
      console.log(`Also serving built SPA from dist/ (open http://localhost:${port}?team=abc&project=sample )`);
      console.log(`For live board sync from the SPA, use ?apiBase=http://localhost:${port}`);
    }
  });
}

module.exports = app;
module.exports.createApp = createApp;
