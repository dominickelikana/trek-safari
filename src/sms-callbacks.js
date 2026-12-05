import express from 'express';
import { secureEqual } from './callback.js';
import { normalizePhone } from './phone.js';
import { transaction } from './db.js';

const messageId = value => typeof value === 'string' && /^[\w:.-]{1,200}$/.test(value);
const optionalText = (value, limit) => value === undefined ||
  (typeof value === 'string' && value.length <= limit && !/[\x00-\x1f]/.test(value));

export function parseIncomingSms(body) {
  if (!body || !messageId(body.id) || !normalizePhone(body.from) ||
      typeof body.text !== 'string' || body.text.length < 1 || body.text.length > 5000 ||
      body.text.includes('\0') || !optionalText(body.to, 64) || !optionalText(body.date, 64)) return null;
  return { id: body.id, phone: normalizePhone(body.from), text: body.text,
    to: body.to || null, date: body.date || null };
}

export function parseDeliveryReport(body) {
  if (!body || !messageId(body.id) || typeof body.status !== 'string' ||
      !/^[a-zA-Z][a-zA-Z _-]{0,63}$/.test(body.status) ||
      !optionalText(body.failureReason, 160)) return null;
  return { id: body.id, status: body.status, failureReason: body.failureReason || null };
}

export async function saveIncomingSms(db, event) {
  await db.query(`INSERT INTO sms_inbox(provider_message_id,phone,destination,message,provider_date)
    VALUES(?,?,?,?,?) ON DUPLICATE KEY UPDATE provider_message_id=provider_message_id`,
  [event.id, event.phone, event.to, event.text, event.date]);
}

export async function saveDeliveryReport(db, event) {
  await db.query(`INSERT INTO sms_delivery_reports(provider_message_id,status,failure_reason)
    VALUES(?,?,?) ON DUPLICATE KEY UPDATE provider_message_id=provider_message_id`,
  [event.id, event.status, event.failureReason]);
}

async function saveChatSms(pool, event) {
  await transaction(pool, async db => {
    let result;
    try {
      result = await db.query(`INSERT INTO sms_inbox(provider_message_id,phone,destination,message,provider_date)
        VALUES(?,?,?,?,?)`, [event.id, event.phone, event.to, event.text, event.date]);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') return;
      throw error;
    }
    await db.query('INSERT INTO sms_chat_jobs(inbox_id) VALUES(?)', [result.insertId]);
  });
}

export function smsCallbacks(pool, token, chatEnabled = false) {
  const router = express.Router();
  const authenticate = (req, res, next) => {
    res.type('text/plain').set('Cache-Control', 'no-store');
    if (!token) return res.status(503).send('SMS callback token is not configured.');
    if (!secureEqual(req.query.token, token)) return res.status(403).send('Unauthorized.');
    next();
  };
  const middleware = [authenticate, express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 20 }), express.json({ limit: '16kb' })];
  for (const [path, parse, save] of [
    ['/sms-incoming', parseIncomingSms, saveIncomingSms],
    ['/sms-delivery', parseDeliveryReport, saveDeliveryReport]
  ]) {
    router.post(path, ...middleware, async (req, res) => {
      const event = parse(req.body);
      if (!event) return res.status(400).send('Invalid SMS callback.');
      try {
        if (chatEnabled && path === '/sms-incoming' && /^ai\s+\S/i.test(event.text.trim())) {
          await saveChatSms(pool, event);
        } else {
          await save(pool, event);
        }
        res.status(200).send('OK');
      } catch {
        console.error('sms_callback_save_failed');
        res.status(503).send('Temporarily unavailable.');
      }
    });
  }
  router.use((err, req, res, next) => {
    res.status(err.status || 500).type('text/plain').send('Invalid or unavailable SMS callback.');
  });
  return router;
}
