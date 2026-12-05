import pg from 'pg';
export function createPool(connectionString) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  return new pg.Pool({ connectionString, max: 10, connectionTimeoutMillis: 1500,
    idleTimeoutMillis: 30000, statement_timeout: 1500, query_timeout: 2000,
    options: '-c timezone=UTC -c idle_in_transaction_session_timeout=10000' });
}
export async function transaction(pool, fn) {
  const db = await pool.connect();
  try { await db.query('BEGIN'); const result = await fn(db); await db.query('COMMIT'); return result; }
  catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; }
  finally { db.release(); }
}
