import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePhone } from '../src/phone.js';
import { parseCallback } from '../src/callback.js';
import { advance, render } from '../src/menu.js';
import { createApp } from '../src/app.js';
import { sendSms } from '../src/sms.js';

test('normalizes Tanzanian and international numbers; rejects malformed values',()=>{
  assert.equal(normalizePhone('0712345678'),'+255712345678');
  assert.equal(normalizePhone('00255712345678'),'+255712345678');
  assert.equal(normalizePhone('+447911123456'),'+447911123456');
  for(const v of ['123','hello',{},null,'+255712345678 ext 1']) assert.equal(normalizePhone(v),null);
});
test('validates gateway fields, sizes and service code',()=>{
  const valid={sessionId:'abc',serviceCode:'*123#',phoneNumber:'0712345678',text:''};
  assert.equal(parseCallback(valid).phone,'+255712345678');
  for(const body of [{...valid,text:['1']},{...valid,text:'a'.repeat(2049)},{...valid,sessionId:''},{...valid,phoneNumber:'123'}]) assert.equal(parseCallback(body),null);
  assert.equal(parseCallback(valid,'*999#'),null);
});
test('language switching, invalid choices and Back preserve language',async()=>{
  let {state:s,response}=await advance({screen:'language',lang:'en'},'2',{});
  assert.match(response,/Ziara/);
  ({state:s}=await advance(s,'1',{}));
  assert.equal(s.screen,'categories');
  const invalid=await advance(s,'99',{}); assert.equal(invalid.state.screen,'categories');
  ({state:s,response}=await advance(s,'0',{})); assert.equal(s.screen,'main'); assert.match(response,/Oda na nafasi zangu/);
  ({state:s}=await advance(s,'6',{})); assert.equal(s.screen,'language');
});
test('orders and bookings history identifies request type, status, listing and quantity',async()=>{
  const rows=[
    {request_type:'tour',reference:'PF-BOOKING',status:'accepted',name:'City walk',quantity:1},
    {request_type:'product',reference:'PF-ORDER',status:'pending',name:'Team jersey',quantity:2}
  ];
  const response=await render({screen:'requests',lang:'en'}, {recent:async()=>rows}, '+255712345678');
  assert.match(response,/Booking PF-BOOKING: accepted\nCity walk x1/);
  assert.match(response,/Order PF-ORDER: pending\nTeam jersey x2/);
  const sw=await render({screen:'requests',lang:'sw'}, {recent:async()=>rows}, '+255712345678');
  assert.match(sw,/Nafasi PF-BOOKING: imekubaliwa/);
  assert.match(sw,/Oda PF-ORDER: inasubiri/);
});
test('self-guided details, quantity and confirmation never claim payment or group acceptance',async()=>{
  const listing={id:1,kind:'tour',name:'Walk',location:'Dar',tour_type:'self_guided',price_minor:'10000',currency:'TZS'};
  const deps={catalog:{get:async()=>listing},phone:'+255712345678'};
  const s={screen:'detail',id:1,lang:'en'};
  assert.match(await render(s,deps.catalog,deps.phone),/Register interest/);
  const next=await advance(s,'1',deps); assert.match(next.response,/Interest\/access request/);
  assert.equal(next.state.screen,'confirm');
  const q={screen:'quantity',kind:'product',id:1,lang:'en'};
  for(const input of ['-1','1.5','1000','x','']) assert.equal((await advance(q,input,deps)).state.screen,'quantity');
});
test('SMS network and provider failures are rejected for retry',async()=>{
  const conf={url:'https://sms.example.test',username:'sandbox',apiKey:'test'};
  await assert.rejects(sendSms({},conf,async()=>{throw new Error('offline');}));
  await assert.rejects(sendSms({},conf,async()=>({ok:true,json:async()=>({SMSMessageData:{Recipients:[{statusCode:401}]}})})));
  await sendSms({},conf,async()=>({ok:true,json:async()=>({SMSMessageData:{Recipients:[{statusCode:101}]}})}));
});
test('HTTP callback uses plain text for invalid forms, malformed JSON, authentication and database outage',async t=>{
  const app=createApp({pool:{connect:async()=>{throw new Error('offline');}},token:'test-secret'});
  const server=app.listen(0,'127.0.0.1'); await new Promise(r=>server.once('listening',r));
  t.after(()=>server.close());
  const url=`http://127.0.0.1:${server.address().port}/ussd`;
  for(const [suffix,body,type,status] of [['','', 'application/x-www-form-urlencoded',403],['?token=test-secret','{}','application/json',400],['?token=test-secret','{','application/json',400],['?token=test-secret','sessionId=x&serviceCode=%2A123%23&phoneNumber=%2B255712345678&text=','application/x-www-form-urlencoded',200]]) {
    const res=await fetch(url+suffix,{method:'POST',headers:{'Content-Type':type},body});
    assert.equal(res.status,status); assert.match(res.headers.get('content-type'),/^text\/plain/); assert.match(await res.text(),/^END /);
  }
});

test('SMS webhooks reject malformed bodies and return non-200 when persistence fails',async t=>{
  const app=createApp({pool:{query:async()=>{throw new Error('offline');}},smsToken:'sms-secret'});
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  t.after(()=>server.close());
  const root=`http://127.0.0.1:${server.address().port}`;
  for(const [path,body,expected] of [
    ['/sms-incoming',{id:'x',from:'+255712345678',text:'Hi'},503],
    ['/sms-delivery',{id:'x',status:'Success'},503],
    ['/sms-incoming',{id:'x',from:[],text:'Hi'},400],
    ['/sms-delivery',{id:'x',status:['Success']},400],
    ['/sms-delivery',{id:'x',status:'Success',failureReason:'x'.repeat(161)},400]
  ]) {
    const res=await fetch(`${root}${path}?token=sms-secret`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal(res.status,expected);
  }
});
