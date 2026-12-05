import { sendSms } from '../src/sms.js';
import { normalizePhone } from '../src/phone.js';
const phone=normalizePhone(process.argv[2]);
const message=process.argv[3];
if(!phone || !message) {
  console.error('Usage: npm run sms -- "+255..." "Your message"'); process.exitCode=1;
} else {
  try {
    await sendSms({phone,message},{url:process.env.AT_SMS_URL,username:process.env.AT_USERNAME,apiKey:process.env.AT_API_KEY,senderId:process.env.AT_SENDER_ID});
    console.log('SMS accepted by Africa\'s Talking.');
  } catch {console.error('SMS failed. Check credentials, sender approval, balance and network.');process.exitCode=1;}
}
