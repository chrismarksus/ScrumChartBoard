'use strict';

const { describe, it, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { createApp } = require('./index.js');

const tempDirs = [];

function makeDataDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scrum-board-'));
  tempDirs.push(dir);
  return dir;
}

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function close(server) {
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

function request(server, method, urlPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : Buffer.from(body);
    const req = http.request({
      hostname: '127.0.0.1',
      port: server.address().port,
      path: urlPath,
      method,
      headers: payload ? {
        'Content-Type': 'application/json',
        'Content-Length': payload.length,
      } : {},
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: Buffer.concat(chunks).toString('utf8'),
        });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

after(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('GET /teams path traversal', () => {
  let server;

  after(async () => {
    if (server) await close(server);
  });

  it('serves a sample file from test/teams', async () => {
    server = await listen(createApp({ dataDir: makeDataDir(), rateLimitMax: 100 }));
    const res = await request(server, 'GET', '/teams/abc/sample-cards.csv');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'] || '', /text\/csv/);
    assert.match(res.body, /title,type,points/);
  });

  const attacks = [
    '/teams/../package.json',
    '/teams/..%2f..%2fpackage.json',
    '/teams/%2e%2e/%2e%2e/package.json',
    '/teams/%2e%2e%2f%2e%2e%2fserver/package.json',
    '/teams/abc/%2e%2e/%2e%2e/%2e%2e/server/package.json',
    '/teams/abc/sample-cards.csv%00.json',
    '/teams/abc/%00/sample-cards.csv',
  ];

  for (const urlPath of attacks) {
    it(`rejects ${urlPath}`, async () => {
      if (!server) server = await listen(createApp({ dataDir: makeDataDir(), rateLimitMax: 100 }));
      const res = await request(server, 'GET', urlPath);
      assert.ok([400, 403, 404].includes(res.status), `expected rejection, got ${res.status} for ${urlPath}`);
      assert.equal(res.body.includes('scrumchartboard-server'), false);
      assert.equal(res.body.includes('title,type,points'), false);
    });
  }

});

describe('board API and rate limiting', () => {
  it('round-trips a board and then returns 429', async () => {
    const app = createApp({ dataDir: makeDataDir(), rateLimitMax: 3, rateLimitWindowMs: 60_000 });
    const server = await listen(app);
    try {
      const payload = JSON.stringify({ cards: [{ title: 'A' }], intervals: [], timelines: [] });
      const saved = await request(server, 'POST', '/board?team=abc&project=sample', payload);
      assert.equal(saved.status, 200);
      assert.equal(JSON.parse(saved.body).ok, true);

      const loaded = await request(server, 'GET', '/board?team=abc&project=sample');
      assert.equal(loaded.status, 200);
      assert.equal(JSON.parse(loaded.body).cards[0].title, 'A');

      const third = await request(server, 'GET', '/board?team=abc&project=sample');
      assert.equal(third.status, 200);

      const limited = await request(server, 'POST', '/board?team=abc&project=sample', payload);
      assert.equal(limited.status, 429);
      assert.match(limited.body, /Too many requests/);
    } finally {
      await close(server);
    }
  });

  it('rate limits GET /teams as well', async () => {
    const app = createApp({ dataDir: makeDataDir(), rateLimitMax: 2, rateLimitWindowMs: 60_000 });
    const server = await listen(app);
    try {
      assert.equal((await request(server, 'GET', '/teams/abc/dashboard.json')).status, 200);
      assert.equal((await request(server, 'GET', '/teams/abc/dashboard.json')).status, 200);
      const limited = await request(server, 'GET', '/teams/abc/dashboard.json');
      assert.equal(limited.status, 429);
    } finally {
      await close(server);
    }
  });
});
