import { categories, clean, money, t } from './i18n.js';
import { PAGE_SIZE, Unavailable } from './services.js';
import { demoListing, supportsDemoPayment } from './demo-data.js';
import { normalizePhone } from './phone.js';
import { attractions } from './attractions.js';
import { sampleMatches } from './matches.js';
const publicText = text => String(text).replace(/\bdemo\b/gi, 'Sample');
const con = text => `CON ${publicText(text)}`;
const end = text => `END ${publicText(text)}`;
function go(s, next) {
  const { stack = [], ...parent } = s;
  return { lang: s.lang, ...next, stack: [...stack, parent] };
}
const backLabel = s => t(s, '0. Back', '0. Rudi');
const typeLabel = (s,l) => l.tour_type === 'self_guided' ? t(s,'Self-guided','Bila mwongozi') : t(s,'Host-led','Na mwenyeji');
const productPrice = (s,l) => l.price_minor == null
  ? t(s,'Ask seller','Uliza muuzaji')
  : money(l.price_minor,l.currency);
function facts(s,l) {
  return [clean(l.name,45), l.kind === 'product' ? t(s,`Price: ${productPrice(s,l)}`,`Bei: ${productPrice(s,l)}`) : '', clean(l.location,30), clean(l.description,80),
    l.kind === 'tour' ? typeLabel(s,l) : l.kind === 'product' ? clean(l.seller,30) : '',
    l.starts_at ? new Date(l.starts_at).toLocaleString('en-GB',{timeZone:'Africa/Dar_es_Salaam',dateStyle:'short',timeStyle:'short'}) + ' EAT' : '',
    l.capacity != null ? t(s, `${l.remaining ?? l.capacity} places left`, `Nafasi ${l.remaining ?? l.capacity}`) : '',
    l.duration_minutes ? `${l.duration_minutes} min` : '', l.kind === 'product' ? '' : money(l.price_minor,l.currency),
    l.kind === 'product' ? (l.stock == null ? t(s,'Available on enquiry','Uliza upatikanaji') : t(s,`Stock: ${l.stock}`,`Zilizopo: ${l.stock}`)) : ''].filter(Boolean).join('\n');
}
export async function render(s, catalog, phone) {
  const back = backLabel(s);
  switch(s.screen) {
    case 'language': return con('Trek Safari\n1. English\n2. Kiswahili');
    case 'main': return con(t(s,'1. Fan Tours\n2. Places and services\n3. Local products\n4. AFCON information\n5. My orders & bookings\n6. Change language\n7. Attractions','1. Ziara za mashabiki\n2. Maeneo na huduma\n3. Bidhaa za ndani\n4. Taarifa za AFCON\n5. Oda na nafasi zangu\n6. Badili lugha\n7. Vivutio'));
    case 'attractions':
      return con(t(s,'1. Well-known attractions\n2. Lesser-known attractions','1. Vivutio maarufu\n2. Vivutio visivyojulikana sana')+'\n'+back);
    case 'attraction-list': {
      const places=Object.entries(attractions).filter(([, place])=>place.group===s.group);
      s.options=places.map(([id])=>id);
      return con([...places.map(([, place],i)=>`${i+1}. ${place.name}`),back].join('\n'));
    }
    case 'attraction-detail': {
      const place=attractions[s.attractionId];
      if(!place) throw new Unavailable();
      return con([place.name,place.location,t(s,place.en,place.sw),t(s,'1. Details by SMS','1. Maelezo kwa SMS'),back].join('\n'));
    }
    case 'categories': return con([...categories[s.kind].map((r,i)=>`${i+1}. ${r[s.lang==='sw'?2:1]}`), ...(s.kind==='tour' ? [t(s,'3. Browse by location','3. Tafuta kwa eneo'),t(s,'4. Enter tour code','4. Weka msimbo wa ziara')] : []),back].join('\n'));
    case 'filter': return con(t(s,'1. All locations\n2. Select location','1. Maeneo yote\n2. Chagua eneo')+'\n'+back);
    case 'locations': {
      const rows = await catalog.locations(s.kind,s.category,s.page || 0);
      s.options=rows.slice(0,PAGE_SIZE); s.more=rows.length>PAGE_SIZE;
      return con([t(s,'Location','Eneo'), ...s.options.map((r,i)=>`${i+1}. ${clean(r,45)}`), ...(s.more?[t(s,'9. Next','9. Zaidi')]:[]), ...(s.page?[t(s,'8. Previous','8. Nyuma')]:[]),back].join('\n'));
    }
    case 'list': {
      const rows=await catalog.list(s.kind,s.category,s.location,s.page || 0);
      s.options=rows.slice(0,PAGE_SIZE).map(l=>l.id); s.more=rows.length>PAGE_SIZE;
      const choices=rows.slice(0,PAGE_SIZE).map((l,i)=>{
        const detail=l.kind==='product' ? productPrice(s,l) : clean(l.location,20)+(l.kind==='tour' ? '; '+typeLabel(s,l) : '');
        return `${i+1}. ${clean(l.name,30)} - ${detail}`;
      });
      return con([
        ...(choices.length ? choices : [t(s,'No active listings.','Hakuna taarifa zinazopatikana.')]),
        ...(s.kind==='product' ? [t(s,'3. Categories','3. Makundi'),t(s,'4. Locations','4. Maeneo')] : []),
        ...(s.more?[t(s,'9. Next','9. Zaidi')]:[]),
        ...(s.page?[t(s,'8. Previous','8. Nyuma')]:[]),back
      ].join('\n'));
    }
    case 'code': return con(t(s,'Enter tour code:','Weka msimbo wa ziara:')+'\n'+back);
    case 'detail': {
      const l=await catalog.get(s.id); if(!l) return end(t(s,'Listing unavailable. Please dial again.','Haipatikani. Tafadhali piga tena.'));
      s.kind=l.kind; s.contact=!!normalizePhone(l.contact_phone) || !!demoListing(l);
      s.quote={price:l.price_minor,currency:l.currency,starts:l.starts_at ? new Date(l.starts_at).toISOString():null};
      return con(facts(s,l)+'\n'+(l.kind==='tour' ? (l.tour_type==='self_guided'?t(s,'1. Register interest / access','1. Omba ufikiaji'):t(s,'1. Request to join','1. Omba kushiriki')) : l.kind==='product'?t(s,'1. Order enquiry','1. Ulizia bidhaa'):s.contact?t(s,'1. Service enquiry','1. Omba huduma'):t(s,'1. Contact enquiry','1. Omba mawasiliano'))+(l.kind==='tour'||s.contact?'\n'+t(s,'2. Details by SMS','2. Maelezo kwa SMS'):'')+'\n'+back);
    }
    case 'quantity': return con(t(s,'Enter quantity (1-999):','Weka idadi (1-999):')+'\n'+back);
    case 'confirm': {
      const l=await catalog.get(s.id); if(!l) throw new Unavailable();
      return con(facts(s,l)+'\n'+(l.kind==='product' ? t(s,`Qty ${s.quantity}. Total: ${l.price_minor == null ? 'ask seller' : money(Number(l.price_minor)*s.quantity,l.currency)}. No payment.`,`Idadi ${s.quantity}. Jumla: ${l.price_minor == null ? 'uliza muuzaji' : money(Number(l.price_minor)*s.quantity,l.currency)}. Hakuna malipo.`) : l.kind==='tour' && l.tour_type==='self_guided'?t(s,'Interest/access request.','Ombi la ufikiaji.'):'')+'\n'+t(s,'1. Confirm pending request','1. Thibitisha ombi')+(supportsDemoPayment(l) && Number(s.quote?.price)>0 ? '\n'+t(s,'2. Payment','2. Malipo') : '')+'\n'+back);
    }
    case 'demo-payment': {
      const total=money(Number(s.quote.price)*s.quantity,s.quote.currency);
      return con(t(s,`Payment: ${total}\nNo real money will be charged.\n1. Confirm payment`,`Malipo: ${total}\nHakuna pesa halisi itakayokatwa.\n1. Thibitisha malipo`)+'\n'+back);
    }
    case 'afcon': return con(t(s,'1. Match information\n2. Stadium information\n3. Nearby food & transport\n4. Travel help','1. Mechi\n2. Viwanja\n3. Chakula na usafiri karibu\n4. Msaada wa safari')+'\n'+back);
    case 'matches':
      return con([t(s,'Sample matches','Mechi za mfano'),
        ...sampleMatches.map((match,i)=>`${i+1}. ${match.teams}`),
        t(s,'3. Match notices','3. Taarifa za mechi'),back].join('\n'));
    case 'match-detail': {
      const match=sampleMatches[s.matchIndex];
      return con([t(s,'Sample match','Mechi ya mfano'),match.teams,
        `${match.stadium}, ${match.city}`,
        t(s,`Visit: ${match.attractions}`,`Tembelea: ${match.attractions}`),
        t(s,`Hotel: ${match.hotel}`,`Hoteli: ${match.hotel}`),back].join('\n'));
    }
    case 'nearby': return con(t(s,'1. Food\n2. Transport','1. Chakula\n2. Usafiri')+'\n'+back);
    case 'info': return con(clean(await catalog.information(s.topic) || t(s,'Verified information unavailable. Check official CAF and venue channels; ask your accommodation for local travel help.','Taarifa zilizothibitishwa hazipatikani. Angalia CAF na taarifa rasmi za uwanja; uliza msaada wa safari kwenye malazi yako.'),250)+'\n'+back);
    case 'requests': {
      const rows=await catalog.recent(phone,s.page || 0); s.more=rows.length>PAGE_SIZE;
      const status = {pending:'inasubiri',accepted:'imekubaliwa',declined:'imekataliwa',fulfilled:'imekamilika'};
      const type = {tour:t(s,'Booking','Nafasi'),place:t(s,'Service request','Ombi la huduma'),product:t(s,'Order','Oda')};
      return con([...(rows.length?rows.slice(0,PAGE_SIZE).map(r=>`${type[r.request_type] || t(s,'Request','Ombi')} ${r.reference}: ${s.lang==='sw'?status[r.status]:r.status}\n${clean(r.name,30)} x${r.quantity}`):[t(s,'No orders or bookings yet.','Hakuna oda au nafasi bado.')]),...(s.more?[t(s,'9. Next','9. Zaidi')]:[]),...(s.page?[t(s,'8. Previous','8. Nyuma')]:[]),back].join('\n'));
    }
    default: throw new Error('Unknown state');
  }
}
export async function advance(s, input, { catalog, requests, phone, key }) {
  let next=s;
  const choose = Number(input);
  if(input==='0' && s.screen!=='main' && s.screen!=='language') {
    const stack=[...(s.stack || [])]; next={...(stack.pop() || {screen:'main',lang:s.lang}),lang:s.lang,stack};
  } else switch(s.screen) {
    case 'language': if(['1','2'].includes(input)) next={screen:'main',lang:input==='2'?'sw':'en'}; break;
    case 'main':
      if(['1','2'].includes(input)) next=go(s,{screen:'categories',kind:['tour','place'][choose-1]});
      if(input==='3') next=go(s,{screen:'list',kind:'product',page:0});
      if(input==='4') next=go(s,{screen:'afcon'});
      if(input==='5') next=go(s,{screen:'requests',page:0});
      if(input==='6') next={screen:'language',lang:s.lang};
      if(input==='7') next=go(s,{screen:'attractions'});
      break;
    case 'attractions':
      if(['1','2'].includes(input)) next=go(s,{screen:'attraction-list',group:input==='1'?'popular':'lesserKnown'});
      break;
    case 'attraction-list':
      if(/^[1-8]$/.test(input) && s.options?.[choose-1]) next=go(s,{screen:'attraction-detail',attractionId:s.options[choose-1]});
      break;
    case 'attraction-detail':
      if(input==='1') {
        const place=attractions[s.attractionId];
        if(!place) throw new Unavailable();
        await requests.enqueue(`attraction:${key}`,phone,`${place.name}, ${place.location}. ${t(s,place.en,place.sw)} ${t(s,place.smsEn,place.smsSw)} ${place.source}`);
        return {state:s,response:end(t(s,'SMS details queued.','Maelezo yatafika kwa SMS.'))};
      }
      break;
    case 'categories': {
      const category=categories[s.kind][choose-1];
      if(category && /^[1-5]$/.test(input)) next=go(s,{screen:s.kind==='place'?'filter':'list',kind:s.kind,category:category[0],page:0});
      else if(s.kind==='tour' && input==='3') next=go(s,{screen:'locations',kind:'tour',page:0});
      else if(s.kind==='tour' && input==='4') next=go(s,{screen:'code'});
      break;
    }
    case 'filter': if(['1','2'].includes(input)) next=go(s,{screen:input==='1'?'list':'locations',kind:s.kind,category:s.category,page:0}); break;
    case 'locations': case 'list': case 'requests':
      if(s.screen==='list' && s.kind==='product' && input==='3') next=go(s,{screen:'categories',kind:s.kind});
      else if(s.screen==='list' && s.kind==='product' && input==='4') next=go(s,{screen:'locations',kind:s.kind,category:s.category,page:0});
      else if(input==='9' && s.more) next={...s,page:(s.page||0)+1};
      else if(input==='8' && s.page>0) next={...s,page:s.page-1};
      else if(s.screen!=='requests' && /^[12]$/.test(input) && s.options?.[choose-1]!=null) next=go(s,s.screen==='list'?{screen:'detail',id:s.options[choose-1]}:{screen:'list',kind:s.kind,category:s.category,location:s.options[choose-1],page:0});
      break;
    case 'code': {
      if(/^[a-zA-Z0-9-]{1,32}$/.test(input)) { const l=await catalog.code(input); if(l) next=go(s,{screen:'detail',id:l.id}); }
      break;
    }
    case 'detail':
      if(input==='1' && (s.kind!=='place'||s.contact)) next=go(s,{screen:s.kind==='product'?'quantity':'confirm',id:s.id,kind:s.kind,quote:s.quote,quantity:1});
      if(input==='2' && (s.kind==='tour'||s.contact)) {
        const l=await catalog.get(s.id); if(!l) throw new Unavailable();
        return {state:s,response:end(await requests.details(l,phone,key,s))};
      }
      break;
    case 'quantity': if(/^[1-9]\d{0,2}$/.test(input)) next=go(s,{screen:'confirm',id:s.id,kind:s.kind,quote:s.quote,quantity:choose}); break;
    case 'confirm': if(input==='1') {
      const r=await requests.create({listingId:s.id,phone,quantity:s.quantity,key,lang:s.lang,quote:s.quote});
      return {state:s,response:end(t(s,`Request ${r.reference}: ${r.status}. Await confirmation; no payment taken.`,`Ombi ${r.reference}: ${r.status==='pending'?'inasubiri':r.status}. Subiri uthibitisho; hakuna malipo.`))};
    } else if(input==='2' && Number(s.quote?.price)>0 && supportsDemoPayment(await catalog.get(s.id))) {
      next=go(s,{screen:'demo-payment',id:s.id,quote:s.quote,quantity:s.quantity});
    } break;
    case 'demo-payment': if(input==='1') {
      const r=await requests.payDemo({listingId:s.id,phone,quantity:s.quantity,key,lang:s.lang,quote:s.quote});
      return {state:s,response:end(t(s,`Payment recorded. No money charged. Request ${r.reference} is ${r.status}.`,`Malipo yamehifadhiwa. Hakuna pesa iliyokatwa. Ombi: ${r.reference}.`))};
    } break;
    case 'afcon':
      if(input==='1') next=go(s,{screen:'matches'});
      if(['2','4'].includes(input)) next=go(s,{screen:'info',topic:input==='2'?'stadiums':'travel'});
      if(input==='3') next=go(s,{screen:'nearby'}); break;
    case 'matches':
      if(input==='3') next=go(s,{screen:'info',topic:'matches'});
      else if(['1','2'].includes(input)) next=go(s,{screen:'match-detail',matchIndex:choose-1});
      break;
    case 'nearby': if(['1','2'].includes(input)) next=go(s,{screen:'locations',kind:'place',category:input==='1'?'food':'transport',page:0}); break;
  }
  return {state:next,response:await render(next,catalog,phone)};
}
