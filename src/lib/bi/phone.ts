// Mirrors public.normalize_customer_phone in the database: the store is in Kuwait (+965),
// so "+965 5096 4369", "0096550964369" and "50964369" are the same customer.
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';

export const normalizePhone = (value: string | null | undefined): string => {
  let digits = '';
  for (const ch of value || '') {
    const idx = ARABIC_DIGITS.indexOf(ch);
    if (idx >= 0) digits += String(idx % 10);
    else if (ch >= '0' && ch <= '9') digits += ch;
  }
  digits = digits.replace(/^00/, '');
  return /^965\d{8}$/.test(digits) ? digits.slice(-8) : digits;
};
