import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';

const configured = Symbol('configured');
function adapter(connection) {
  return {
    async query(sql, values = []) {
      const [result] = values.length
        ? await connection.execute({ sql, timeout: 2000 }, values)
        : await connection.query({ sql, timeout: 2000 });
      return Array.isArray(result)
        ? { rows: result, rowCount: result.length }
        : { rows: [], rowCount: result.affectedRows, insertId: result.insertId };
    },
    release() { connection.release(); }
  };
}
export function createPool(connectionString) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  const url = new URL(connectionString);
  if (url.protocol !== 'mysql:') throw new Error('DATABASE_URL must use mysql://');
  const pool = mysql.createPool({
    host: url.hostname, port: Number(url.port || 3306),
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.slice(1)),
    charset: 'utf8mb4', timezone: 'Z', supportBigNumbers: true, bigNumberStrings: true,
    connectionLimit: 10, queueLimit: 10, connectTimeout: 1500,
    ...(url.searchParams.has('serverPublicKeyPath')
      ? { serverPublicKey: readFileSync(url.searchParams.get('serverPublicKeyPath')) } : {}),
    // For hosted MySQL, opt in to TLS with certificate verification.
    ...(url.searchParams.get('ssl') === 'true' ? { ssl: { rejectUnauthorized: true } } : {})
  });
  const api = {
    async connect() {
      let expired = false;
      let timer;
      const acquisition = pool.getConnection().then(connection => {
        if (expired) { connection.release(); throw new Error('Database acquisition timed out'); }
        return connection;
      });
      let connection;
      try {
        connection = await Promise.race([acquisition, new Promise((_, reject) => {
          timer = setTimeout(() => { expired = true; reject(new Error('Database acquisition timed out')); }, 2000);
        })]);
      } finally { clearTimeout(timer); }
      try {
        if (!connection.connection[configured]) {
          await connection.query("SET SESSION time_zone = '+00:00', innodb_lock_wait_timeout = 2");
          await connection.query('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
          connection.connection[configured] = true;
        }
        return adapter(connection);
      } catch (error) { connection.release(); throw error; }
    },
    async query(sql, values) {
      const db = await api.connect();
      try { return await db.query(sql, values); } finally { db.release(); }
    },
    end() { return pool.end(); }
  };
  return api;
}
export async function transaction(pool, fn) {
  const db = await pool.connect();
  try { await db.query('START TRANSACTION'); const result = await fn(db); await db.query('COMMIT'); return result; }
  catch (e) { await db.query('ROLLBACK').catch(() => {}); throw e; }
  finally { db.release(); }
}
