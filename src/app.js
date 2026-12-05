import express from 'express';
import { callback, parseCallback, secureEqual, TEMPORARY } from './callback.js';
import { smsCallbacks } from './sms-callbacks.js';
export function createApp({pool, token='', smsToken=token, serviceCode='', ttl=15, production=false,smsChatEnabled=false}) {
  if(production && (!token || !serviceCode)) throw new Error('Production requires USSD_CALLBACK_TOKEN and USSD_SERVICE_CODE');
  const app=express(); app.disable('x-powered-by');
  app.use(smsCallbacks(pool, smsToken, smsChatEnabled));
  app.get('/ussd', (req,res)=>{
    res.type('text/plain').set('Cache-Control','no-store')
      .send('Trek Safari USSD endpoint is running. Send a POST request with sessionId, serviceCode, phoneNumber and text. Configure this URL as the Africa\'s Talking USSD callback.');
  });
  app.post('/ussd', (req,res,next)=>{
    res.type('text/plain').set('Cache-Control','no-store');
    if(token && !secureEqual(req.query.token,token)) return res.status(403).send('END Unauthorized.');
    next();
  }, express.urlencoded({extended:false,limit:'8kb',parameterLimit:10}), express.json({limit:'8kb'}), async(req,res)=>{
    const c=parseCallback(req.body,serviceCode);
    if(!c) return res.status(400).send('END Invalid callback.');
    res.send(await callback(pool,c,ttl));
  });
  app.use((err,req,res,next)=>{ res.status(err.status || 500).type('text/plain').send(TEMPORARY); });
  return app;
}
