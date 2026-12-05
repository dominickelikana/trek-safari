import { randomBytes, createHash } from 'node:crypto';
import { demoListing, demoConfirmation, supportsDemoPayment } from './demo-data.js';
import { normalizePhone } from './phone.js';
import { clean, money, t } from './i18n.js';
const hashKey = key => createHash('sha256').update(key).digest('hex');
export const PAGE_SIZE = 2;
export class Unavailable extends Error {}
export class CatalogService {
  constructor(db) { this.db = db; }
  async list(kind, category, location, page = 0) {
    return (await this.db.query(`SELECT * FROM listings WHERE active AND kind=?
      AND (? IS NULL OR category=?) AND (? IS NULL OR location=?)
      ORDER BY id LIMIT ? OFFSET ?`, [kind, category || null, category || null, location || null, location || null, PAGE_SIZE + 1, page * PAGE_SIZE])).rows;
  }
  async locations(kind, category, page = 0) {
    return (await this.db.query(`SELECT DISTINCT location FROM listings WHERE active AND kind=?
      AND (? IS NULL OR category=?) ORDER BY location LIMIT ? OFFSET ?`,
    [kind, category || null, category || null, PAGE_SIZE + 1, page * PAGE_SIZE])).rows.map(r => r.location);
  }
  async get(id) { return (await this.db.query(`SELECT l.*, CASE WHEN l.capacity IS NULL THEN NULL ELSE greatest(0,l.capacity-(SELECT count(*) AS count FROM requests r WHERE r.listing_id=l.id AND r.status='accepted')) END AS remaining FROM listings l WHERE l.id=? AND l.active`, [id])).rows[0]; }
  async code(code) { return (await this.db.query("SELECT * FROM listings WHERE active AND kind='tour' AND upper(code)=upper(?)", [code])).rows[0]; }
  async recent(phone, page = 0) {
    return (await this.db.query(`SELECT r.*, l.name FROM requests r JOIN listings l ON l.id=r.listing_id
      WHERE r.phone=? ORDER BY r.id DESC LIMIT ? OFFSET ?`, [phone, PAGE_SIZE + 1, page * PAGE_SIZE])).rows;
  }
  async information(topic) {
    return (await this.db.query('SELECT content FROM information WHERE topic=? AND verified_at<=now() AND valid_until>now()', [topic])).rows[0]?.content;
  }
}
export class RequestService {
  constructor(db) { this.db = db; }
  async enqueue(key, phone, message) {
    const normalized = normalizePhone(phone);
    if (normalized) await this.db.query('INSERT INTO sms_outbox(dedupe_key,phone,message) VALUES(?,?,?) ON DUPLICATE KEY UPDATE dedupe_key=dedupe_key', [hashKey(key), normalized, message]);
  }
  async create({ listingId, phone, quantity = 1, key, lang, quote, demoPayment = false }) {
    phone = normalizePhone(phone);
    key = hashKey(key);
    if (!phone || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) throw new Unavailable();
    // Caller provides a transaction. Lock the listing to serialize stock/capacity checks.
    const existing = (await this.db.query('SELECT * FROM requests WHERE idempotency_key=?', [key])).rows[0];
    if (existing) return existing;
    const l = (await this.db.query('SELECT * FROM listings WHERE id=? FOR UPDATE', [listingId])).rows[0];
    if (!l?.active || (demoPayment && !supportsDemoPayment(l))) throw new Unavailable();
    if (quote && (String(quote.price) !== String(l.price_minor) || quote.currency !== l.currency || quote.starts !== (l.starts_at ? new Date(l.starts_at).toISOString() : null))) throw new Unavailable();
    if (l.kind === 'place' && !normalizePhone(l.contact_phone) && !demoListing(l)) throw new Unavailable();
    if (l.kind === 'tour') {
      const duplicate = (await this.db.query("SELECT * FROM requests WHERE phone=? AND listing_id=? AND status IN ('pending','accepted')", [phone, l.id])).rows[0];
      if (duplicate) return duplicate;
      const count = Number((await this.db.query("SELECT count(*) AS count FROM requests WHERE listing_id=? AND status='accepted'", [l.id])).rows[0].count);
      if ((l.starts_at && new Date(l.starts_at) <= new Date()) || (l.capacity != null && count >= l.capacity)) throw new Unavailable();
    }
    if (l.kind === 'product' && l.stock != null && l.stock < quantity) throw new Unavailable();
    const reference = 'PF-' + randomBytes(6).toString('hex').toUpperCase();
    const inserted = await this.db.query(`INSERT INTO requests(reference,request_type,phone,listing_id,quantity,language,unit_price_minor,currency,idempotency_key)
      VALUES(?,?,?,?,?,?,?,?,?)`, [reference,l.kind,phone,l.id,quantity,lang,l.price_minor,l.currency,key]);
    const r = (await this.db.query('SELECT * FROM requests WHERE id=?', [inserted.insertId])).rows[0];
    const s = { lang };
    await this.enqueue(`request:${r.id}:visitor`, phone, demoListing(l) ? `${demoConfirmation(l.kind,lang)} Ref: ${reference}. ${clean(l.name)} x${quantity}.` : t(s,
      `Trek Safari: ${reference} pending. ${clean(l.name)} x${quantity}. Await confirmation. No payment taken.`,
      `Trek Safari: ${reference} inasubiri. ${clean(l.name)} x${quantity}. Subiri uthibitisho. Hakuna malipo yaliyofanyika.`));
    await this.enqueue(`request:${r.id}:owner`, l.owner_phone || l.contact_phone,
      `Trek Safari: ${reference}, ${l.kind}, ${clean(l.name)} x${quantity}. Caller ${phone}. Pending; review before accepting.`);
    return r;
  }
  async payDemo(input) {
    if (!input.quote || Number(input.quote.price) <= 0) throw new Unavailable();
    const request = await this.create({ ...input, demoPayment: true });
    if (Number(request.quantity) !== input.quantity ||
        String(request.unit_price_minor) !== String(input.quote.price) ||
        request.currency !== input.quote.currency) throw new Unavailable();
    const amount = Number(request.unit_price_minor) * request.quantity;
    await this.db.query(`INSERT INTO demo_payments(request_id,amount_minor,currency)
      VALUES(?,?,?) ON DUPLICATE KEY UPDATE request_id=request_id`, [request.id, amount, request.currency]);
    return request;
  }
  async details(l, phone, key, s) {
    const demo = demoListing(l);
    await this.enqueue(key, phone, demo ? demo.sms[s.lang === 'sw' ? 'sw' : 'en'] : `${clean(l.name,100)}. ${clean(l.description,300)}. ${clean(l.location)}. ${l.tour_type || ''} ${l.starts_at ? new Date(l.starts_at).toISOString() : ''} ${money(l.price_minor,l.currency)} ${normalizePhone(l.contact_phone) || ''}`);
    return t(s, 'SMS details queued.', 'Maelezo yatafika kwa SMS.');
  }
}
