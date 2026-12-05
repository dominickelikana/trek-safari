import { timingSafeEqual } from 'node:crypto';
import { normalizePhone } from './phone.js';
import { CatalogService, RequestService, Unavailable } from './services.js';
import { advance, render } from './menu.js';
import { transaction } from './db.js';
export const TEMPORARY = 'END Service temporarily unavailable. Please try again later. / Huduma haipatikani. Jaribu tena.';
export function secureEqual(a,b) {
  return typeof a==='string' && typeof b==='string' && Buffer.byteLength(a)===Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
}
export function parseCallback(body, serviceCode) {
  if(!body || ['sessionId','serviceCode','phoneNumber','text'].some(k=>typeof body[k]!=='string')) return null;
  const {sessionId,text} = body, phone=normalizePhone(body.phoneNumber);
  if(!phone || !/^[\w.-]{1,128}$/.test(sessionId) || !/^[*#\d]{1,64}$/.test(body.serviceCode) || (serviceCode && body.serviceCode!==serviceCode) || text.length>2048 || text.split('*').length>80 || /[\x00-\x1f]/.test(text)) return null;
  return {sessionId,phone,text,serviceCode:body.serviceCode};
}
export async function callback(pool, c, ttl=15) {
  try { return await transaction(pool,async db=>{
    await db.query(`INSERT INTO ussd_sessions(session_id,phone,service_code,state,responses,expires_at) VALUES(?,?,?,?,?,TIMESTAMPADD(MINUTE,?,NOW())) ON DUPLICATE KEY UPDATE session_id=session_id`,[c.sessionId,c.phone,c.serviceCode,JSON.stringify({screen:'language',lang:'en'}),'{}',ttl]);
    const row=(await db.query('SELECT *, expires_at>now() AS valid FROM ussd_sessions WHERE session_id=? FOR UPDATE',[c.sessionId])).rows[0];
    row.state = typeof row.state === 'string' ? JSON.parse(row.state) : row.state;
    row.responses = typeof row.responses === 'string' ? JSON.parse(row.responses) : row.responses;
    if(row.phone!==c.phone || row.service_code!==c.serviceCode || Number(row.valid)!==1) return 'END Session expired. Please dial again.';
    if(Object.hasOwn(row.responses,c.text)) return row.responses[c.text];
    if(row.last_text!==null && row.responses[row.last_text]?.startsWith('END')) return row.responses[row.last_text];
    const catalog=new CatalogService(db), requests=new RequestService(db);
    let state=row.state,response;
    if(row.last_text===null) {
      if(c.text!=='') return 'END Session not started. Please dial again.';
      response=await render(state,catalog,c.phone);
    } else {
      const prefix=row.last_text ? row.last_text+'*' : '';
      if(!c.text.startsWith(prefix) || c.text===row.last_text || c.text.slice(prefix.length).includes('*')) return 'END Invalid session sequence. Please dial again.';
      const input=c.text.slice(prefix.length).trim();
      ({state,response}=await advance(state,input,{catalog,requests,phone:c.phone,key:`${c.sessionId}:${c.text}`}));
    }
    await db.query('UPDATE ussd_sessions SET state=?,last_text=?,responses=? WHERE session_id=?',[JSON.stringify(state),c.text,JSON.stringify({...row.responses,[c.text]:response}),c.sessionId]);
    return response;
  }); } catch(e) {
    if(e instanceof Unavailable) return 'END Listing changed or unavailable. Please dial again to review.';
    // Avoid logging request bodies, phone numbers, credentials or SQL values.
    console.error('ussd_callback_failed', e.code || e.name);
    return TEMPORARY;
  }
}
