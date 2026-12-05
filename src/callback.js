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
    await db.query(`INSERT INTO ussd_sessions(session_id,phone,service_code,expires_at) VALUES($1,$2,$3,now()+$4*interval '1 minute') ON CONFLICT DO NOTHING`,[c.sessionId,c.phone,c.serviceCode,ttl]);
    const row=(await db.query('SELECT *, expires_at>now() AS valid FROM ussd_sessions WHERE session_id=$1 FOR UPDATE',[c.sessionId])).rows[0];
    if(row.phone!==c.phone || row.service_code!==c.serviceCode || !row.valid) return 'END Session expired. Please dial again.';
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
    await db.query('UPDATE ussd_sessions SET state=$2,last_text=$3,responses=responses||$4::jsonb WHERE session_id=$1',[c.sessionId,state,c.text,JSON.stringify({[c.text]:response})]);
    return response;
  }); } catch(e) {
    if(e instanceof Unavailable) return 'END Listing changed or unavailable. Please dial again to review.';
    // Avoid logging request bodies, phone numbers, credentials or SQL values.
    console.error('ussd_callback_failed', e.code || e.name);
    return TEMPORARY;
  }
}
