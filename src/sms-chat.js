import { transaction } from './db.js';
import { RequestService } from './services.js';

export const defaultGeminiModel = 'gemini-3.8-flash';
const turn = (role, text) => ({ role, parts: [{ text }] });
const question = message => message.trim().replace(/^ai\s+/i, '').slice(0, 500);

export async function geminiReply(contents, { apiKey, model }, fetcher = fetch) {
  const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(12000),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: 'You are Trek Safari’s SMS assistant. Reply in the user’s language with one plain-text answer under 130 characters. Help with travel questions and say when you are unsure. Never claim to book trips, take payments, or have live availability. Do not ask for sensitive personal information.' }] },
      contents,
      generationConfig: { maxOutputTokens: 512 }
    })
  });
  if (!response.ok) throw new Error(`Gemini HTTP ${response.status}`);
  const result = await response.json();
  const parts = result.candidates?.[0]?.content?.parts ?? [];
  const reply = parts.filter(part => !part.thought && typeof part.text === 'string')
    .map(part => part.text).join(' ').replace(/\s+/g, ' ').trim();
  if (!reply) return 'I could not answer that. Try a different question.';
  const characters = Array.from(reply);
  return characters.length > 140 ? characters.slice(0, 137).join('').trimEnd() + '...' : reply;
}

export function processSmsChat(pool, config, generate = geminiReply) {
  return transaction(pool, async db => {
    const job = (await db.query(`SELECT j.inbox_id, j.attempts, i.phone, i.destination, i.message
      FROM sms_chat_jobs j JOIN sms_inbox i ON i.id=j.inbox_id
      WHERE j.reply IS NULL AND j.attempts<3 AND j.available_at<=NOW(3)
        AND NOT EXISTS (
          SELECT 1 FROM sms_chat_jobs earlier JOIN sms_inbox incoming ON incoming.id=earlier.inbox_id
          WHERE earlier.inbox_id<j.inbox_id AND earlier.reply IS NULL AND earlier.attempts<3
            AND incoming.phone=i.phone AND incoming.destination <=> i.destination
        )
      ORDER BY j.inbox_id LIMIT 1 FOR UPDATE OF j SKIP LOCKED`)).rows[0];
    if (!job) return false;
    const previous = (await db.query(`SELECT i.message, j.reply FROM sms_chat_jobs j
      JOIN sms_inbox i ON i.id=j.inbox_id
      WHERE i.phone=? AND i.destination <=> ? AND i.id<? AND j.reply IS NOT NULL
        AND i.received_at>=NOW(3)-INTERVAL 1 DAY
      ORDER BY i.id DESC LIMIT 3`, [job.phone, job.destination, job.inbox_id])).rows;
    const contents = previous.reverse().flatMap(item => [turn('user', question(item.message)), turn('model', item.reply)]);
    contents.push(turn('user', question(job.message)));
    let reply;
    try {
      reply = await generate(contents, config);
    } catch {
      await db.query(`UPDATE sms_chat_jobs SET attempts=attempts+1,
        available_at=TIMESTAMPADD(SECOND,30*POWER(2,attempts-1),NOW(3)) WHERE inbox_id=?`, [job.inbox_id]);
      console.error('sms_chat_generation_failed', job.inbox_id);
      return true;
    }
    await new RequestService(db).enqueue(`sms-chat:${job.inbox_id}`, job.phone, reply);
    await db.query('UPDATE sms_chat_jobs SET reply=? WHERE inbox_id=?', [reply, job.inbox_id]);
    return true;
  });
}
