import { createPool, transaction } from './db.js';
import { sendSms } from './sms.js';
import { defaultGeminiModel, processSmsChat } from './sms-chat.js';
const pool=createPool(process.env.DATABASE_URL);
const config={url:process.env.AT_SMS_URL,username:process.env.AT_USERNAME,apiKey:process.env.AT_API_KEY,senderId:process.env.AT_SENDER_ID};
if(!config.url||!config.username||!config.apiKey) throw new Error('Configure AT_SMS_URL, AT_USERNAME, AT_API_KEY before starting worker');
const chat = { apiKey: process.env.GEMINI_API_KEY, model: process.env.GEMINI_MODEL || defaultGeminiModel };
let stopped=false;
for(const sig of ['SIGINT','SIGTERM']) process.on(sig,()=>{stopped=true;});
try {
  while(!stopped) {
    let found=false;
    try { await transaction(pool,async db=>{
      const job=(await db.query('SELECT * FROM sms_outbox WHERE sent_at IS NULL AND attempts<5 AND available_at<=now() ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED')).rows[0];
      if(!job) return;
      found=true;
      try {
        const recipients=await sendSms(job,config);
        await db.query('UPDATE sms_outbox SET sent_at=now(),attempts=attempts+1,provider_message_id=? WHERE id=?',[recipients[0].messageId || null,job.id]);
      } catch {
        await db.query("UPDATE sms_outbox SET available_at=TIMESTAMPADD(SECOND,30*POWER(2,attempts),NOW()),attempts=attempts+1 WHERE id=?",[job.id]);
        console.error('sms_delivery_failed',job.id);
      }
    }); } catch(e) {console.error('sms_worker_failed',e.code || e.name);}
    if (chat.apiKey && !stopped) {
      try { found = await processSmsChat(pool, chat) || found; }
      catch (error) { console.error('sms_chat_worker_failed', error.code || error.name); }
    }
    if(!found) await new Promise(resolve=>setTimeout(resolve,1000));
  }
} finally {await pool.end();}
