import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
export function normalizePhone(value) {
  if (typeof value !== 'string' || !/^[+\d ()-]{6,30}$/.test(value)) return null;
  const number = parsePhoneNumberFromString(value.startsWith('00') ? '+' + value.slice(2) : value, 'TZ');
  return number?.isValid() ? number.number : null;
}
