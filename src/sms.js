export async function sendSms(job, {url,username,apiKey,senderId}, fetcher=fetch) {
  if(!url || !username || !apiKey || new URL(url).protocol!=='https:') throw new Error('SMS configuration missing or insecure');
  const body=new URLSearchParams({username,to:job.phone,message:job.message});
  if(senderId) body.set('from',senderId);
  const res=await fetcher(url,{method:'POST',headers:{apiKey,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(3000)});
  if(!res.ok) throw new Error('SMS HTTP failure');
  const result=await res.json();
  const recipients=result.SMSMessageData?.Recipients;
  if(!recipients?.length || recipients.some(r=>Number(r.statusCode)!==101)) throw new Error('SMS rejected');
  return recipients;
}
