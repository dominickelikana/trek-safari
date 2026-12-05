import { readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { createPool } from '../src/db.js';

export async function migrate(pool) {
  const db=await pool.connect();
  let locked=false;
  let lock;
  try {
    const database=(await db.query('SELECT DATABASE() AS name')).rows[0].name;
    lock='pamoja-migrate-'+createHash('sha256').update(database).digest('hex').slice(0,32);
    locked=Number((await db.query('SELECT GET_LOCK(?, 0) AS acquired',[lock])).rows[0].acquired)===1;
    if(!locked) throw new Error('Another migration is running');
    await db.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY, checksum CHAR(64) NOT NULL,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB`);
    for(const name of (await readdir(new URL('../migrations/',import.meta.url))).filter(n=>n.endsWith('.sql')).sort()) {
      const sql=await readFile(new URL('../migrations/'+name,import.meta.url),'utf8');
      const checksum=createHash('sha256').update(sql).digest('hex');
      const applied=(await db.query('SELECT checksum FROM schema_migrations WHERE name=?',[name])).rows[0];
      if(applied) {
        if(applied.checksum!==checksum) throw new Error(`Applied migration changed: ${name}`);
        continue;
      }
      // MySQL DDL commits implicitly. These files contain rerunnable CREATE TABLE
      // statements, no procedures or semicolons inside literals.
      for(const statement of sql.split(';').map(s=>s.trim()).filter(Boolean)) await db.query(statement);
      await db.query('INSERT INTO schema_migrations(name,checksum) VALUES(?,?)',[name,checksum]);
      console.log('Applied',name);
    }
  } finally {
    if(locked) await db.query('SELECT RELEASE_LOCK(?)',[lock]).catch(()=>{});
    db.release();
  }
}
if(import.meta.url === new URL(process.argv[1], 'file:').href) {
  const pool=createPool(process.env.DATABASE_URL);
  try { await migrate(pool); } finally { await pool.end(); }
}
