'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const { Pool, types } = require('pg');

// Return DATE columns as plain 'YYYY-MM-DD' strings (not JS Date objects)
types.setTypeParser(1082, (v) => v);

const PORT = Number(process.env.PORT || 3000);

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'albumflow',
  user: process.env.DB_USER || 'albumflow',
  password: process.env.DB_PASSWORD,
  max: 10,
  connectionTimeoutMillis: 5000,
});
pool.on('error', (err) => console.error('Idle DB client error:', err.message));

// ── DB bootstrap (runs in background so /api/health can report status) ──
let dbReady = false;
async function initDb() {
  for (let attempt = 1; ; attempt++) {
    try {
      await pool.query(fs.readFileSync(path.join(__dirname, 'db', 'init.sql'), 'utf8'));
      const { rows } = await pool.query('SELECT count(*)::int AS n FROM projects');
      if (rows[0].n === 0 && process.env.SEED_DEMO_DATA !== 'false') {
        await pool.query(fs.readFileSync(path.join(__dirname, 'db', 'seed.sql'), 'utf8'));
        console.log('Seeded demo data');
      }
      dbReady = true;
      console.log('Database ready');
      return;
    } catch (err) {
      console.error(`DB init attempt ${attempt} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, Math.min(attempt * 2000, 10000)));
    }
  }
}

// ── Helpers ──
const PROJECT_SQL = `
  SELECT p.*,
         COALESCE(
           json_agg(json_build_object('stage', h.stage, 'date', h.completed_on,
                                      'actor', h.actor, 'note', h.note) ORDER BY h.stage)
           FILTER (WHERE h.id IS NOT NULL), '[]') AS history
  FROM projects p
  LEFT JOIN stage_history h ON h.project_id = p.id`;

const toProject = (r) => ({
  id: r.id,
  name: r.name,
  client: r.client,
  company: r.company,
  photographer: r.photographer,
  weddingDate: r.wedding_date,
  location: r.location,
  albumType: r.album_type,
  qty: r.qty,
  notes: r.notes,
  stage: r.stage,
  createdAt: r.created_at,
  history: r.history,
});

const str = (v, max, fallback = '') =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback;
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v));
const wrap = (fn) => (req, res, next) => fn(req, res, next).catch(next);

// ── App ──
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', async (req, res) => {
  try {
    if (!dbReady) throw new Error('database not initialised');
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(503).json({ status: 'error' });
  }
});

app.get('/api/projects', wrap(async (req, res) => {
  const { rows } = await pool.query(`${PROJECT_SQL} GROUP BY p.id ORDER BY p.created_at DESC, p.id DESC`);
  res.json(rows.map(toProject));
}));

app.post('/api/projects', wrap(async (req, res) => {
  const b = req.body || {};
  const name = str(b.name, 200);
  const client = str(b.client, 200);
  if (!name || !client || !isDate(b.weddingDate)) {
    return res.status(400).json({ error: 'name, client and a valid weddingDate are required' });
  }
  const qty = Math.min(20, Math.max(1, parseInt(b.qty, 10) || 1));

  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    const ins = await conn.query(
      `INSERT INTO projects (name, client, company, photographer, wedding_date, location, album_type, qty, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [name, client, str(b.company, 200, '—'), str(b.photographer, 200, '—'), b.weddingDate,
       str(b.location, 200, '—'), str(b.albumType, 100, '30x30 cm Premium'), qty, str(b.notes, 2000)]
    );
    const id = ins.rows[0].id;
    await conn.query('INSERT INTO stage_history (project_id, stage) VALUES ($1, 1)', [id]);
    await conn.query('COMMIT');
    const { rows } = await pool.query(`${PROJECT_SQL} WHERE p.id = $1 GROUP BY p.id`, [id]);
    res.status(201).json(toProject(rows[0]));
  } catch (err) {
    await conn.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}));

app.post('/api/projects/:id/advance', wrap(async (req, res) => {
  const b = req.body || {};
  const actor = str(b.actor, 200, 'Unknown');
  const date = isDate(b.date) ? b.date : new Date().toISOString().slice(0, 10);
  const tracking = str(b.tracking, 100);
  const note = (str(b.note, 2000) + (tracking ? ` Tracking: ${tracking}.` : '')).trim();

  const conn = await pool.connect();
  try {
    await conn.query('BEGIN');
    const cur = await conn.query('SELECT stage FROM projects WHERE id = $1 FOR UPDATE', [req.params.id]);
    if (!cur.rows.length) {
      await conn.query('ROLLBACK');
      return res.status(404).json({ error: 'Project not found' });
    }
    const stage = cur.rows[0].stage;
    if (stage >= 7) {
      await conn.query('ROLLBACK');
      return res.status(400).json({ error: 'Project is already delivered' });
    }
    await conn.query(
      `INSERT INTO stage_history (project_id, stage, completed_on, actor, note)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (project_id, stage)
       DO UPDATE SET completed_on = EXCLUDED.completed_on, actor = EXCLUDED.actor, note = EXCLUDED.note`,
      [req.params.id, stage, date, actor, note]
    );
    await conn.query('UPDATE projects SET stage = stage + 1 WHERE id = $1', [req.params.id]);
    await conn.query(
      'INSERT INTO stage_history (project_id, stage) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [req.params.id, stage + 1]
    );
    await conn.query('COMMIT');
  } catch (err) {
    await conn.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
  const { rows } = await pool.query(`${PROJECT_SQL} WHERE p.id = $1 GROUP BY p.id`, [req.params.id]);
  res.json(toProject(rows[0]));
}));

app.delete('/api/projects/:id', wrap(async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM projects WHERE id = $1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Project not found' });
  res.status(204).end();
}));

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, () => console.log(`AlbumFlow listening on :${PORT}`));
initDb();

// Graceful shutdown so `docker stop` / redeploys are fast and clean
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`${sig} received, shutting down`);
    server.close(() => pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 8000).unref();
  });
}
