// Clipmint API + static server. Serves the web app and stores clips and AI data in Postgres.
// Start: npm start (PORT defaults to 8787, DATABASE_URL defaults to postgres://localhost:5432/clipmint)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pool, init } = require('./db');

const PORT = +(process.env.PORT || 8787);
const ROOT = path.join(__dirname, '..', 'web');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain', '.css': 'text/css' };

const send = (res, status, body) => {
  const data = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data), 'Access-Control-Allow-Origin': '*' });
  res.end(data);
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > 50 * 1024 * 1024) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('Body is not valid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

/* ---------- data helpers ---------- */
function clipParams(c = {}) {
  return [
    c.client_id, c.title == null ? null : String(c.title), c.hook_text == null ? null : String(c.hook_text),
    c.start_s == null ? null : +c.start_s, c.end_s == null ? null : +c.end_s,
    c.score == null ? null : Math.round(+c.score), c.why == null ? null : String(c.why), c.caption == null ? null : String(c.caption),
    JSON.stringify(c.hashtags || []), JSON.stringify(c.keywords || []), JSON.stringify(c.emojis || []),
    c.sub_scores == null ? null : JSON.stringify(c.sub_scores), c.ai == null ? null : JSON.stringify(c.ai),
    c.coaching == null ? null : JSON.stringify(c.coaching), c.research == null ? null : JSON.stringify(c.research),
    c.translation == null ? null : JSON.stringify(c.translation), JSON.stringify(c.edits || {}),
    c.style == null ? null : JSON.stringify(c.style), c.segments == null ? null : JSON.stringify(c.segments),
    c.overlays == null ? null : JSON.stringify(c.overlays),
  ];
}

async function upsertClip(sourceId, c) {
  const q = `INSERT INTO clips (source_id, client_id, title, hook_text, start_s, end_s, score, why, caption, hashtags, keywords, emojis,
      sub_scores, ai, coaching, research, translation, edits, style, segments, overlays)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb,$19::jsonb,$20::jsonb,$21::jsonb)
    ON CONFLICT (source_id, client_id) DO UPDATE SET
      title = COALESCE(EXCLUDED.title, clips.title), hook_text = COALESCE(EXCLUDED.hook_text, clips.hook_text),
      start_s = COALESCE(EXCLUDED.start_s, clips.start_s), end_s = COALESCE(EXCLUDED.end_s, clips.end_s),
      score = COALESCE(EXCLUDED.score, clips.score), why = COALESCE(EXCLUDED.why, clips.why), caption = COALESCE(EXCLUDED.caption, clips.caption),
      hashtags = EXCLUDED.hashtags, keywords = EXCLUDED.keywords, emojis = EXCLUDED.emojis,
      sub_scores = COALESCE(EXCLUDED.sub_scores, clips.sub_scores), ai = COALESCE(EXCLUDED.ai, clips.ai),
      coaching = COALESCE(EXCLUDED.coaching, clips.coaching), research = COALESCE(EXCLUDED.research, clips.research),
      translation = COALESCE(EXCLUDED.translation, clips.translation), edits = EXCLUDED.edits,
      style = COALESCE(EXCLUDED.style, clips.style), segments = COALESCE(EXCLUDED.segments, clips.segments),
      overlays = COALESCE(EXCLUDED.overlays, clips.overlays), updated_at = now()
    RETURNING id, client_id`;
  return pool.query(q, [sourceId, ...clipParams(c)]);
}

/* ---------- API ---------- */
const routes = [
  ['GET', /^\/api\/health$/, async () => ({ ok: true, db: (await pool.query('SELECT 1 AS ok')).rows[0].ok === 1 })],
  ['GET', /^\/api\/sources$/, async () => ({ sources: (await pool.query('SELECT id, fingerprint, file_name, file_size, duration_s, language, provider, model, created_at, updated_at FROM sources ORDER BY created_at DESC LIMIT 100')).rows })],
  ['POST', /^\/api\/sources$/, async (_m, body) => {
    if (!body.fingerprint || !body.file_name) throw Object.assign(new Error('fingerprint and file_name are required'), { status: 400 });
    const r = await pool.query(`INSERT INTO sources (fingerprint, file_name, file_size, last_modified, duration_s, language, provider, model, transcript)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
      ON CONFLICT (fingerprint) DO UPDATE SET
        file_name = EXCLUDED.file_name, file_size = COALESCE(EXCLUDED.file_size, sources.file_size),
        last_modified = COALESCE(EXCLUDED.last_modified, sources.last_modified),
        duration_s = COALESCE(EXCLUDED.duration_s, sources.duration_s), language = COALESCE(EXCLUDED.language, sources.language),
        provider = COALESCE(EXCLUDED.provider, sources.provider), model = COALESCE(EXCLUDED.model, sources.model),
        transcript = COALESCE(EXCLUDED.transcript, sources.transcript), updated_at = now()
      RETURNING id, fingerprint, file_name, duration_s, language, provider, model, created_at, updated_at`,
      [body.fingerprint, String(body.file_name), body.file_size == null ? null : +body.file_size, body.last_modified == null ? null : +body.last_modified,
        body.duration_s == null ? null : +body.duration_s, body.language || null, body.provider || null, body.model || null,
        body.transcript == null ? null : JSON.stringify(body.transcript)]);
    return { source: r.rows[0] };
  }],
  ['PATCH', /^\/api\/sources\/(\d+)$/, async (m, body) => {
    const r = await pool.query(`UPDATE sources SET
        duration_s = COALESCE($2, duration_s), language = COALESCE($3, language),
        provider = COALESCE($4, provider), model = COALESCE($5, model),
        transcript = COALESCE($6::jsonb, transcript), updated_at = now()
      WHERE id = $1 RETURNING id, fingerprint, file_name, duration_s, language, provider, model, updated_at`,
      [+m[1], body.duration_s == null ? null : +body.duration_s, body.language || null, body.provider || null, body.model || null,
        body.transcript == null ? null : JSON.stringify(body.transcript)]);
    if (!r.rows.length) throw Object.assign(new Error('Source not found'), { status: 404 });
    return { source: r.rows[0] };
  }],
  ['GET', /^\/api\/clips$/, async (_m, _b, url) => {
    const sid = url.searchParams.get('source_id');
    const r = await pool.query(`SELECT c.*, (SELECT count(*)::int FROM ai_outputs a WHERE a.clip_id = c.id) AS ai_count,
        (SELECT count(*)::int FROM exports e WHERE e.clip_id = c.id) AS export_count
      FROM clips c ${sid ? 'WHERE c.source_id = $1' : ''} ORDER BY c.created_at DESC, c.id DESC LIMIT 200`, sid ? [+sid] : []);
    return { clips: r.rows };
  }],
  ['GET', /^\/api\/clips\/(\d+)$/, async (m) => {
    const c = await pool.query('SELECT * FROM clips WHERE id = $1', [+m[1]]);
    if (!c.rows.length) throw Object.assign(new Error('Clip not found'), { status: 404 });
    const ai = await pool.query('SELECT id, kind, provider, model, data, created_at FROM ai_outputs WHERE clip_id = $1 ORDER BY created_at', [+m[1]]);
    const ex = await pool.query('SELECT id, file_name, format, aspect, width, height, size_bytes, created_at FROM exports WHERE clip_id = $1 ORDER BY created_at', [+m[1]]);
    return { clip: c.rows[0], ai_outputs: ai.rows, exports: ex.rows };
  }],
  ['POST', /^\/api\/clips$/, async (_m, body) => {
    const sourceId = +body.source_id;
    if (!sourceId) throw Object.assign(new Error('source_id is required'), { status: 400 });
    const list = Array.isArray(body.clips) ? body.clips : body.clip ? [body.clip] : [];
    if (!list.length) throw Object.assign(new Error('clip or clips is required'), { status: 400 });
    const saved = [];
    for (const c of list) {
      if (!c || !c.client_id) throw Object.assign(new Error('client_id is required'), { status: 400 });
      saved.push((await upsertClip(sourceId, c)).rows[0]);
    }
    return { clips: saved };
  }],
  ['POST', /^\/api\/ai$/, async (_m, body) => {
    if (!body.kind || body.data == null) throw Object.assign(new Error('kind and data are required'), { status: 400 });
    const sourceId = body.source_id == null ? null : +body.source_id;
    let clipId = body.clip_id == null ? null : +body.clip_id;
    if (!clipId && sourceId && body.client_id) {
      const c = await pool.query('SELECT id FROM clips WHERE source_id = $1 AND client_id = $2', [sourceId, String(body.client_id)]);
      clipId = c.rows[0]?.id || null;
    }
    const data = JSON.stringify(body.data);
    const r = await pool.query(`INSERT INTO ai_outputs (source_id, clip_id, kind, provider, model, data) VALUES ($1,$2,$3,$4,$5,$6::jsonb)
      RETURNING id, source_id, clip_id, kind, provider, model, created_at`, [sourceId, clipId, String(body.kind), body.provider || null, body.model || null, data]);
    if (clipId) {
      const col = { coach: 'coaching', research: 'research', translation: 'translation', clip_pick: 'ai' }[body.kind];
      if (col) await pool.query(`UPDATE clips SET ${col} = $2::jsonb, updated_at = now() WHERE id = $1`, [clipId, data]);
    }
    return { ai_output: r.rows[0] };
  }],
  ['POST', /^\/api\/exports$/, async (_m, body) => {
    const sourceId = body.source_id == null ? null : +body.source_id;
    let clipId = body.clip_id == null ? null : +body.clip_id;
    if (!clipId && sourceId && body.client_id) {
      const c = await pool.query('SELECT id FROM clips WHERE source_id = $1 AND client_id = $2', [sourceId, String(body.client_id)]);
      clipId = c.rows[0]?.id || null;
    }
    if (!clipId) throw Object.assign(new Error('Clip not found'), { status: 404 });
    const r = await pool.query(`INSERT INTO exports (clip_id, file_name, format, aspect, width, height, size_bytes) VALUES ($1,$2,$3,$4,$5,$6,$7)
      RETURNING id, clip_id, file_name, format, aspect, width, height, size_bytes, created_at`,
      [clipId, body.file_name || null, body.format || null, body.aspect || null, body.width == null ? null : +body.width, body.height == null ? null : +body.height, body.size_bytes == null ? null : +body.size_bytes]);
    return { export: r.rows[0] };
  }],
];

/* ---------- static files (web app) ---------- */
function serveStatic(req, res, pathname) {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'no-cache',
      'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless',
    });
    fs.createReadStream(file).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  if (req.method === 'OPTIONS' && pathname.startsWith('/api/')) {
    res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'content-type' });
    return res.end();
  }
  if (pathname.startsWith('/api/')) {
    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        let db = false, error = '';
        try { db = (await pool.query('SELECT 1')).rows.length > 0; } catch (e) { error = e.message; }
        return send(res, 200, { ok: true, db, error: error || undefined });
      }
      const route = routes.find(([method, re]) => method === req.method && re.test(pathname));
      if (!route) return send(res, 404, { error: 'Not found' });
      const body = req.method === 'GET' ? {} : await readBody(req);
      const out = await route[2](pathname.match(route[1]), body, url);
      return send(res, 200, out);
    } catch (e) {
      return send(res, e.status || 500, { error: String(e.message || e) });
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  serveStatic(req, res, pathname);
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Could not start: port ${PORT} is already in use. Stop the other server or run with PORT=<other port> npm start.`);
  } else {
    console.error('Could not start:', e.message);
  }
  process.exit(1);
});

init()
  .then(() => server.listen(PORT, '127.0.0.1', () => console.log(`Clipmint server: http://127.0.0.1:${PORT}`)))
  .catch((e) => { console.error('Could not start: database setup failed:', e.message); process.exit(1); });
