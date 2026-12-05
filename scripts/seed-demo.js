import { pathToFileURL } from 'node:url';
import { createPool, transaction } from '../src/db.js';
import { DEMO_LISTINGS, DEMO_INFORMATION } from '../src/demo-data.js';
import { normalizePhone } from '../src/phone.js';

export async function seedDemo(pool, contactPhone) {
  const phone = contactPhone ? normalizePhone(contactPhone) : null;
  if (contactPhone && !phone) throw new Error('DEMO_CONTACT_PHONE must be a valid simulator phone number');
  return transaction(pool, async db => {
    for (const item of DEMO_LISTINGS) {
      await db.query(`INSERT INTO listings
        (code,kind,category,name,description,location,active,tour_type,starts_at,capacity,duration_minutes,price_minor,currency,seller,stock,contact_phone,owner_phone)
        VALUES (?,?,?,?,?,?,TRUE,?,?,?,?,?,'TZS',?,?,?,?) ON DUPLICATE KEY UPDATE code=code`,
      [item.code,item.kind,item.category,item.name,item.description,item.location,item.tour_type || null,
        item.starts_at || null,item.capacity ?? null,item.duration_minutes ?? null,item.price_minor ?? null,
        item.seller || null,item.stock ?? null,phone,phone]);
    }
    for (const [topic, content] of Object.entries(DEMO_INFORMATION)) {
      await db.query(`INSERT INTO information(topic,content,source_url,verified_at,valid_until)
        VALUES(?,?,'demo:hardcoded-sandbox-data',NOW(),'2099-12-31 23:59:59')
        ON DUPLICATE KEY UPDATE topic=topic`,[topic,content]);
    }
    return DEMO_LISTINGS.length;
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = createPool(process.env.DATABASE_URL);
  try {
    const count = await seedDemo(pool, process.env.DEMO_CONTACT_PHONE);
    console.log(`${count} hardcoded demo listings ready. Existing listings and AFCON content were preserved.`);
    if (!process.env.DEMO_CONTACT_PHONE) console.log('Demo owner/seller notifications disabled; visitor SMS uses the caller number.');
  } finally { await pool.end(); }
}
