import { randomBytes } from 'node:crypto';
import { normalizePhone } from './phone.js';
import { clean, money, t } from './i18n.js';
export const PAGE_SIZE = 2;
export class Unavailable extends Error {}
export class CatalogService {
  constructor(db) { this.db = db; }
  async list(kind, category, location, page = 0) {
    return (await this.db.query(`SELECT * FROM listings WHERE active AND kind=$1
      AND ($2::text IS NULL OR category=$2) AND ($3::text IS NULL OR location=$3)
      ORDER BY id LIMIT $4 OFFSET $5`, [kind, category || null, location || null, PAGE_SIZE + 1, page * PAGE_SIZE])).rows;
  }
  async locations(kind, category, page = 0) {
    return (await this.db.query(`SELECT DISTINCT location FROM listings WHERE active AND kind=$1
      AND ($2::text IS NULL OR category=$2) ORDER BY location LIMIT $3 OFFSET $4`,
    [kind, category || null, PAGE_SIZE + 1, page * PAGE_SIZE])).rows.map(r => r.location);
  }
  async get(id) { return (await this.db.query(`SELECT l.*, CASE WHEN l.capacity IS NULL THEN NULL ELSE greatest(0,l.capacity-(SELECT count(*) FROM requests r WHERE r.listing_id=l.id AND r.status='accepted')) END AS remaining FROM listings l WHERE l.id=$1 AND l.active`, [id])).rows[0]; }
  async code(code) { return (await this.db.query("SELECT * FROM listings WHERE active AND kind='tour' AND upper(code)=upper($1)", [code])).rows[0]; }
  async recent(phone, page = 0) {
    return (await this.db.query(`SELECT r.*, l.name FROM requests r JOIN listings l ON l.id=r.listing_id
      WHERE r.phone=$1 ORDER BY r.id DESC LIMIT $2 OFFSET $3`, [phone, PAGE_SIZE + 1, page * PAGE_SIZE])).rows;
  }
  async information(topic) {
    return (await this.db.query('SELECT content FROM information WHERE topic=$1 AND verified_at<=now() AND valid_until>now()', [topic])).rows[0]?.content;
  }
}
export class RequestService {
  constructor(db) { this.db = db; }
  async enqueue(key, phone, message) {
    const normalized = normalizePhone(phone);
    if (normalized) await this.db.query('INSERT INTO sms_outbox(dedupe_key,phone,message) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [key, normalized, message]);
  }
  async create({ listingId, phone, quantity = 1, key, lang, quote }) {
    phone = normalizePhone(phone);
    if (!phone || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) throw new Unavailable();
    // Caller provides a transaction. Lock the listing to serialize stock/capacity checks.
    const existing = (await this.db.query('SELECT * FROM requests WHERE idempotency_key=$1', [key])).rows[0];
    if (existing) return existing;
    const l = (await this.db.query('SELECT * FROM listings WHERE id=$1 FOR UPDATE', [listingId])).rows[0];
    if (!l?.active) throw new Unavailable();
    if (quote && (String(quote.price) !== String(l.price_minor) || quote.currency !== l.currency || quote.starts !== (l.starts_at ? new Date(l.starts_at).toISOString() : null))) throw new Unavailable();
    if (l.kind === 'place' && !normalizePhone(l.contact_phone)) throw new Unavailable();
    if (l.kind === 'tour') {
      const duplicate = (await this.db.query("SELECT * FROM requests WHERE phone=$1 AND listing_id=$2 AND status IN ('pending','accepted')", [phone, l.id])).rows[0];
      if (duplicate) return duplicate;
      const count = Number((await this.db.query("SELECT count(*) FROM requests WHERE listing_id=$1 AND status='accepted'", [l.id])).rows[0].count);
      if ((l.starts_at && new Date(l.starts_at) <= new Date()) || (l.capacity != null && count >= l.capacity)) throw new Unavailable();
    }
    if (l.kind === 'product' && l.stock != null && l.stock < quantity) throw new Unavailable();
    const reference = 'PF-' + randomBytes(6).toString('hex').toUpperCase();
    const r = (await this.db.query(`INSERT INTO requests(reference,request_type,phone,listing_id,quantity,language,unit_price_minor,currency,idempotency_key)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`, [reference,l.kind,phone,l.id,quantity,lang,l.price_minor,l.currency,key])).rows[0];
    const s = { lang };
    await this.enqueue(`request:${r.id}:visitor`, phone, t(s,
      `Pamoja Fan: ${reference} pending. ${clean(l.name)} x${quantity}. Await confirmation. No payment taken.`,
      `Pamoja Fan: ${reference} inasubiri. ${clean(l.name)} x${quantity}. Subiri uthibitisho. Hakuna malipo yaliyofanyika.`));
    await this.enqueue(`request:${r.id}:owner`, l.owner_phone || l.contact_phone,
      `Pamoja Fan: ${reference}, ${l.kind}, ${clean(l.name)} x${quantity}. Caller ${phone}. Pending; review before accepting.`);
    return r;
  }
  async details(l, phone, key, s) {
    await this.enqueue(key, phone, `${clean(l.name,100)}. ${clean(l.description,300)}. ${clean(l.location)}. ${l.tour_type || ''} ${l.starts_at ? new Date(l.starts_at).toISOString() : ''} ${money(l.price_minor,l.currency)} ${normalizePhone(l.contact_phone) || ''}`);
    return t(s, 'SMS details queued.', 'Maelezo yatafika kwa SMS.');
  }
}
