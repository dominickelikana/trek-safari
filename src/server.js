import { createPool } from './db.js';
import { createApp } from './app.js';
const pool=createPool(process.env.DATABASE_URL);
const ttl=Number(process.env.SESSION_TTL_MINUTES || 15);
if(!Number.isInteger(ttl)||ttl<1||ttl>60) throw new Error('SESSION_TTL_MINUTES must be 1-60');
const app=createApp({pool,token:process.env.USSD_CALLBACK_TOKEN,smsToken:process.env.SMS_CALLBACK_TOKEN || process.env.USSD_CALLBACK_TOKEN,serviceCode:process.env.USSD_SERVICE_CODE,ttl,smsChatEnabled:Boolean(process.env.GEMINI_API_KEY),production:process.env.NODE_ENV==='production'});
const port=Number(process.env.PORT || 3000);
if(!Number.isInteger(port)||port<0||port>65535) throw new Error('PORT must be an integer from 0 to 65535');
const server=app.listen(port);
server.once('listening',()=>console.log(`Trek Safari USSD running on port ${server.address().port}`));
server.once('error',async error=>{
  console.error(error.code==='EADDRINUSE'
    ? `Port ${port} is already in use. Stop the other server before running npm run dev again.`
    : `Unable to start Trek Safari USSD (${error.code || error.name}).`);
  await pool.end();
  process.exitCode=1;
});
for(const signal of ['SIGTERM','SIGINT']) process.on(signal,()=>server.close(async()=>{await pool.end();process.exit(0);}));
