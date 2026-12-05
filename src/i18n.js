export const t = (s, en, sw) => s.lang === 'sw' ? sw : en;
export const clean = (value, limit = 65) => String(value ?? '').replace(/[\r\n*#\x00-\x1f]/g, ' ').slice(0, limit);
export const money = (minor, currency = 'TZS') => minor == null ? '' : `${currency} ${(Number(minor) / 100).toFixed(2)}`;
export const categories = {
 tour: [['food','Food tours','Ziara za chakula'],['culture','Culture & attractions','Utamaduni na vivutio']],
 place: [['food','Food','Chakula'],['accommodation','Accommodation','Malazi'],['transport','Transport','Usafiri'],['attractions','Attractions','Vivutio'],['operators','Tour operators','Waendeshaji ziara']],
 product: [['jerseys','Jerseys','Jezi'],['souvenirs','Souvenirs','Kumbukumbu'],['crafts','Crafts','Sanaa'],['food','Food products','Bidhaa za chakula']]
};
