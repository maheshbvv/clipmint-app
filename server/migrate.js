// Creates the Clipmint tables in Postgres. Safe to run again: statements use IF NOT EXISTS.
const { pool, init } = require('./db');

init()
  .then(async () => {
    const r = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('sources','clips','ai_outputs','exports') ORDER BY 1");
    console.log('Clipmint schema ready: ' + r.rows.map((x) => x.table_name).join(', '));
    await pool.end();
  })
  .catch((e) => { console.error('Could not set up the database:', e.message); process.exit(1); });
