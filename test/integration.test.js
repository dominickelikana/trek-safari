import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createPool, transaction } from '../src/db.js';
import { callback } from '../src/callback.js';
import { createApp } from '../src/app.js';
import { RequestService, Unavailable } from '../src/services.js';

test('PostgreSQL: callback retries, requests, privacy, capacity, stock and transactional SMS', {skip:!process.env.TEST_DATABASE_URL},async()=>{
  const pool=createPool(process.env.TEST_DATABASE_URL), schema='test_'+randomUUID().replaceAll('-','');
  pool.options.options += ` -c search_path=${schema}`;
  await pool.query(`CREATE SCHEMA ${schema}`);
  let server;
  try {
    await pool.query(await readFile(new URL('../migrations/001_initial.sql',import.meta.url),'utf8'));
    await pool.query(await readFile(new URL('../migrations/002_sms_callbacks.sql',import.meta.url),'utf8'));
    server=createApp({pool,token:'test-token'}).listen(0,'127.0.0.1');
    await new Promise(r=>server.once('listening',r));
    const root=`http://127.0.0.1:${server.address().port}`;
    const post=async(path,body,token='test-token')=>fetch(`${root}${path}?token=${token}`,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(body)});
    const incoming={id:'ATXid_incoming',from:'0712345678',to:'12345',text:'Hello Pamoja',date:'2026-12-05 12:00:00'};
    assert.equal((await post('/sms-incoming',incoming,'wrong-token')).status,403);
    assert.equal((await pool.query('SELECT * FROM sms_inbox')).rowCount,0);
    for(let i=0;i<2;i++) assert.equal((await post('/sms-incoming',incoming)).status,200);
    const inbox=(await pool.query('SELECT * FROM sms_inbox')).rows;
    assert.equal(inbox.length,1);assert.equal(inbox[0].phone,'+255712345678');assert.equal(inbox[0].message,incoming.text);
    assert.equal((await post('/sms-incoming',{...incoming,id:'bad',from:'invalid'})).status,400);
    const report={id:'ATXid_outgoing',status:'Success'};
    for(let i=0;i<2;i++) assert.equal((await post('/sms-delivery',report)).status,200);
    assert.equal((await pool.query('SELECT * FROM sms_delivery_reports')).rowCount,1);
    // Delivery may precede the provider response; correlation still works later.
    await pool.query("INSERT INTO sms_outbox(dedupe_key,phone,message,provider_message_id,sent_at) VALUES('test-sent','+255712345678','test',$1,now())",[report.id]);
    assert.equal((await pool.query('SELECT * FROM sms_outbox o JOIN sms_delivery_reports d ON o.provider_message_id=d.provider_message_id')).rowCount,1);
    await pool.query('DELETE FROM sms_outbox');
    const tour=(await pool.query("INSERT INTO listings(kind,category,name,location,active,tour_type,capacity,owner_phone,price_minor) VALUES('tour','food','Test Walk','Dar',true,'self_guided',1,'+255713345678',10000) RETURNING *")).rows[0];
    const product=(await pool.query("INSERT INTO listings(kind,category,name,location,active,stock,price_minor,seller) VALUES('product','jerseys','Test Jersey','Dar',true,3,20000,'Test Seller') RETURNING *")).rows[0];
    const phone='+255712345678';
    let sid=randomUUID(),text='';
    const step=async input=>{if(input!==undefined) text=text?text+'*'+input:input;return callback(pool,{sessionId:sid,phone,serviceCode:'*123#',text});};
    assert.match(await step(),/^CON/);
    await step('1'); await step('1'); await step('1');
    assert.match(await step('1'),/Self-guided/);
    assert.match(await step('1'),/Interest\/access/);
    const confirmed=await step('1'); assert.match(confirmed,/^END Request PF-.*pending/);
    assert.equal(await step(),confirmed);
    assert.equal((await pool.query('SELECT * FROM requests')).rowCount,1);
    assert.equal((await pool.query('SELECT * FROM sms_outbox')).rowCount,2);
    const create=(params)=>transaction(pool,db=>new RequestService(db).create({listingId:tour.id,phone,lang:'en',key:randomUUID(),...params}));
    const duplicates=await Promise.all([create({}),create({})]); assert.equal(duplicates[0].reference,duplicates[1].reference);
    await pool.query("UPDATE requests SET status='accepted'");
    await assert.rejects(create({phone:'+255714345678'}),Unavailable);
    await assert.rejects(create({listingId:product.id,quantity:4}),Unavailable);
    const order=await create({listingId:product.id,quantity:2}); assert.equal(order.status,'pending');
    assert.equal(order.unit_price_minor,'20000');
    await assert.rejects(create({listingId:product.id,quantity:1,quote:{price:1,currency:'TZS',starts:null}}),Unavailable);
    sid=randomUUID(); text=''; await step(); await step('1'); const history=await step('5'); assert.match(history,/PF-/);
    const otherSession=randomUUID();
    for(const text of ['', '1','1*5']) {
      const response=await callback(pool,{sessionId:otherSession,phone:'+255714345678',serviceCode:'*123#',text});
      if(text==='1*5') assert.match(response,/No requests/);
    }
    assert.match(await callback(pool,{sessionId:otherSession,phone,serviceCode:'*123#',text:''}),/^END Session expired/);
    await pool.query('UPDATE ussd_sessions SET expires_at=now()-interval \'1 minute\'');
    assert.match(await step(),/^END Session expired/);
    // Exercise product quantity/review and service enquiry through the actual callback engine.
    sid=randomUUID();text='';await step();await step('2');await step('3');await step('1');await step('1');
    assert.match(await step('1'),/Test Jersey/);
    await step('1'); assert.match(await step('2'),/400.00/);
    assert.match(await step('1'),/^END.*PF-/);
    await pool.query("INSERT INTO listings(kind,category,name,location,active,contact_phone) VALUES('place','food','Test Cafe','Dar',true,'+255713345678')");
    sid=randomUUID();text='';await step();await step('1');await step('2');await step('1');await step('2');
    await step('1');await step('1');assert.match(await step('1'),/Confirm pending/);
    assert.match(await step('1'),/^END.*PF-/);
    assert.equal((await pool.query("SELECT * FROM requests WHERE request_type='place'")).rowCount,1);
    // Pagination keeps selection IDs stable and invalid inputs do not skip screens.
    for(let i=0;i<3;i++) await pool.query("INSERT INTO listings(kind,category,name,location,active,tour_type) VALUES('tour','food',$1,'Dar',true,'self_guided')",['Extra '+i]);
    sid=randomUUID();text='';await step();await step('1');await step('1');
    assert.match(await step('1'),/9. Next/);assert.match(await step('99'),/9. Next/);
    assert.match(await step('9'),/8. Previous/);assert.match(await step('8'),/Test Walk/);
    const before=(await pool.query('SELECT * FROM sms_outbox')).rowCount;
    await assert.rejects(transaction(pool,async db=>{await new RequestService(db).create({listingId:product.id,phone,lang:'en',quantity:1,key:randomUUID()});throw new Error('rollback');}));
    assert.equal((await pool.query('SELECT * FROM sms_outbox')).rowCount,before);
  } finally {if(server) await new Promise(resolve=>server.close(resolve));await pool.query(`DROP SCHEMA ${schema} CASCADE`);await pool.end();}
});
