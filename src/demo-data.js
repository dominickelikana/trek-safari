// Fictional sandbox listings. These are test examples, not operating businesses.
const tour = (code, category, name, location, type, price, duration, smsEn, smsSw) => ({
  code, kind: 'tour', category, name: `Demo ${name}`, location,
  description: 'Sandbox test tour only. No real booking or activity.',
  tour_type: type, price_minor: price, duration_minutes: duration,
  ...(type === 'host_led' ? { starts_at: '2030-01-15 10:00:00', capacity: 20 } : {}),
  sms: { en: smsEn, sw: smsSw }
});
const place = (code, category, name, location, smsEn, smsSw) => ({
  code, kind: 'place', category, name: `Demo ${name}`, location,
  description: 'Fictional place for sandbox testing only.',
  sms: { en: smsEn, sw: smsSw }
});
const product = (code, category, name, location, price, smsEn, smsSw) => ({
  code, kind: 'product', category, name: `Demo ${name}`, location,
  description: 'Sample product for sandbox testing. No real sale.',
  seller: 'Demo Trek Safari Seller', stock: 50, price_minor: price,
  sms: { en: smsEn, sw: smsSw }
});

export const DEMO_LISTINGS = [
  tour('DEMO-FOOD1','food','Street Food Walk','Dar es Salaam','self_guided',1500000,90,
    'DEMO: Street Food Walk, Dar es Salaam. Self-guided, 90 min, TZS 15000. Register interest/access only. No real booking.',
    'JARIBIO: Ziara ya chakula Dar es Salaam. Bila mwongozi, dakika 90, TZS 15000. Ombi la ufikiaji tu; si nafasi halisi.'),
  tour('DEMO-FOOD2','food','Spice Tasting','Zanzibar','host_led',2500000,120,
    'DEMO: Host-led Spice Tasting, Zanzibar. Sample date 15 Jan 2030, 13:00 EAT. 120 min, TZS 25000. Not a real event.',
    'JARIBIO: Ziara ya viungo na mwenyeji Zanzibar. Tarehe ya mfano 15 Jan 2030, saa 13:00 EAT. TZS 25000. Si tukio halisi.'),
  tour('DEMO-FOOD3','food','Market Food Trail','Arusha','self_guided',1000000,60,
    'DEMO: Market Food Trail, Arusha. Self-guided, 60 min, TZS 10000. Sandbox activity only.',
    'JARIBIO: Ziara ya soko Arusha. Bila mwongozi, dakika 60, TZS 10000. Kwa majaribio tu.'),
  tour('DEMO-CULTURE1','culture','City Culture Walk','Dar es Salaam','self_guided',2000000,120,
    'DEMO: City Culture Walk, Dar es Salaam. Self-guided, 120 min, TZS 20000. Sandbox activity only.',
    'JARIBIO: Ziara ya utamaduni Dar es Salaam. Bila mwongozi, dakika 120, TZS 20000. Kwa majaribio tu.'),
  tour('DEMO-CULTURE2','culture','Old Town Stories','Zanzibar','host_led',3000000,90,
    'DEMO: Host-led Old Town Stories, Zanzibar. Sample date 15 Jan 2030, 13:00 EAT. TZS 30000. Not a real event.',
    'JARIBIO: Hadithi za mji na mwenyeji Zanzibar. Tarehe ya mfano 15 Jan 2030, saa 13:00 EAT. TZS 30000. Si tukio halisi.'),
  place('DEMO-CAFE1','food','Fan Cafe','Dar es Salaam',
    'DEMO: Fan Cafe, Dar es Salaam. Sample food listing. No real business or reservation.',
    'JARIBIO: Fan Cafe, Dar es Salaam. Mfano wa chakula tu; si biashara au nafasi halisi.'),
  place('DEMO-CAFE2','food','Spice Kitchen','Zanzibar',
    'DEMO: Spice Kitchen, Zanzibar. Sample food listing. No real business or reservation.',
    'JARIBIO: Spice Kitchen, Zanzibar. Mfano wa chakula tu; si biashara halisi.'),
  place('DEMO-CAFE3','food','Market Cafe','Arusha',
    'DEMO: Market Cafe, Arusha. Sample food listing. No real business or reservation.',
    'JARIBIO: Market Cafe, Arusha. Mfano wa chakula tu; si biashara halisi.'),
  place('DEMO-HOTEL1','accommodation','Fan Lodge','Dar es Salaam',
    'DEMO: Fan Lodge, Dar es Salaam. Sample accommodation enquiry. No room has been reserved.',
    'JARIBIO: Fan Lodge, Dar es Salaam. Mfano wa ombi la malazi. Hakuna chumba kilichohifadhiwa.'),
  place('DEMO-TRANSPORT1','transport','City Shuttle','Dar es Salaam',
    'DEMO: City Shuttle, Dar es Salaam. Sample transport enquiry. No vehicle has been booked.',
    'JARIBIO: City Shuttle, Dar es Salaam. Mfano wa usafiri. Hakuna gari lililohifadhiwa.'),
  place('DEMO-ATTRACTION1','attractions','Culture Gallery','Arusha',
    'DEMO: Culture Gallery, Arusha. Sample attraction listing. No ticket has been issued.',
    'JARIBIO: Culture Gallery, Arusha. Mfano wa kivutio. Hakuna tiketi iliyotolewa.'),
  place('DEMO-OPERATOR1','operators','Fan Adventures','Zanzibar',
    'DEMO: Fan Adventures, Zanzibar. Sample tour operator. No real operator has been contacted.',
    'JARIBIO: Fan Adventures, Zanzibar. Mfano wa mwendeshaji ziara. Hakuna kampuni halisi iliyotafutwa.'),
  product('DEMO-JERSEY1','jerseys','Fan Jersey','Dar es Salaam',3500000,
    'DEMO: Fan Jersey from Demo Trek Safari Seller. TZS 35000 each. Sample stock: 50. No real sale or payment.',
    'JARIBIO: Jezi ya shabiki, Demo Trek Safari Seller. TZS 35000 kila moja. Mfano wa bidhaa 50. Hakuna mauzo au malipo halisi.'),
  product('DEMO-JERSEY2','jerseys','Away Jersey','Arusha',4000000,
    'DEMO: Away Jersey, TZS 40000 each. Sample product only. No payment.',
    'JARIBIO: Jezi ya ugenini, TZS 40000 kila moja. Bidhaa ya mfano tu. Hakuna malipo.'),
  product('DEMO-JERSEY3','jerseys','Training Jersey','Zanzibar',2500000,
    'DEMO: Training Jersey, TZS 25000 each. Sample product only. No payment.',
    'JARIBIO: Jezi ya mazoezi, TZS 25000 kila moja. Bidhaa ya mfano tu. Hakuna malipo.'),
  product('DEMO-SOUVENIR1','souvenirs','Fan Keyring','Dar es Salaam',500000,
    'DEMO: Fan Keyring, TZS 5000 each. Seller: Demo Trek Safari Seller. No real sale or payment.',
    'JARIBIO: Kishikio cha funguo, TZS 5000 kila moja. Muuzaji: Demo Trek Safari Seller. Hakuna mauzo halisi.'),
  product('DEMO-CRAFT1','crafts','Beaded Bracelet','Arusha',1000000,
    'DEMO: Beaded Bracelet, TZS 10000 each. Seller: Demo Trek Safari Seller. No real sale or payment.',
    'JARIBIO: Bangili ya shanga, TZS 10000 kila moja. Muuzaji: Demo Trek Safari Seller. Hakuna mauzo halisi.'),
  product('DEMO-SNACK1','food','Spice Snack Pack','Zanzibar',800000,
    'DEMO: Spice Snack Pack, TZS 8000 each. Seller: Demo Trek Safari Seller. No real sale or payment.',
    'JARIBIO: Kifurushi cha vitafunwa, TZS 8000 kila moja. Muuzaji: Demo Trek Safari Seller. Hakuna mauzo halisi.')
];

export const DEMO_INFORMATION = {
  matches: 'DEMO / JARIBIO: No real match fixtures are supplied. Check official CAF announcements for confirmed matches. Hakuna ratiba halisi hapa.',
  stadiums: 'DEMO / JARIBIO: No official stadium or gate information is supplied. Check your confirmed ticket and official venue notices. Thibitisha taarifa rasmi za uwanja.',
  travel: 'DEMO / JARIBIO: Travel-help menu test. Ask your accommodation about local transport and verify arrangements before travelling. Uliza msaada wa usafiri kwenye malazi yako.'
};

export function demoListing(listing) {
  return DEMO_LISTINGS.find(item => item.code === listing?.code && item.name === listing?.name);
}
export function supportsDemoPayment(listing) {
  return Boolean(demoListing(listing)) && Number(listing.price_minor) > 0;
}
export function demoConfirmation(kind, lang) {
  const messages = {
    tour: { en: 'DEMO: Your tour interest/join request is pending. No real booking or payment.', sw: 'JARIBIO: Ombi lako la ziara linasubiri. Hakuna nafasi au malipo halisi.' },
    place: { en: 'DEMO: Your service enquiry is pending. No real business has been contacted.', sw: 'JARIBIO: Ombi lako la huduma linasubiri. Hakuna biashara halisi iliyotafutwa.' },
    product: { en: 'DEMO: Your product enquiry is pending. No sale or payment has been completed.', sw: 'JARIBIO: Ombi lako la bidhaa linasubiri. Hakuna mauzo au malipo yaliyofanyika.' }
  };
  return messages[kind][lang === 'sw' ? 'sw' : 'en'];
}
