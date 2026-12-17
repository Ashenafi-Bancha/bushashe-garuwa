/** Types and helpers shared by the guest emails and the team alerts */

export type Lang = 'en' | 'am';
export type Rendered = { subject: string; html: string; text: string };

/** Guests get their email in the language they used on the website; Wolaytta falls back to English until it is translated */
export const langOf = (value: string): Lang => (value === 'am' ? 'am' : 'en');

export function formatDate(iso: string, lang: Lang): string {
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(lang === 'am' ? 'am-ET' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/** What a visitor ticked on the Plan Your Visit form, in words */
export const EXPERIENCES: Record<string, Record<Lang, string>> = {
  heritage: { en: 'Heritage tour', am: 'የቅርስ ጉብኝት' },
  cultural: { en: 'Cultural experience', am: 'ባህላዊ ተሞክሮ' },
  food: { en: 'Traditional food', am: 'ባህላዊ ምግብ' },
  restaurant: { en: 'Restaurant', am: 'ምግብ ቤት' },
  guesthouse: { en: 'Guesthouse stay', am: 'በእንግዳ ማረፊያ ማደር' },
  group: { en: 'Group visit', am: 'የቡድን ጉብኝት' },
  education: { en: 'Educational visit', am: 'ትምህርታዊ ጉብኝት' },
  meeting: { en: 'Meeting hall', am: 'የስብሰባ አዳራሽ' },
};

/** Where a guest sends a deposit (modules/payments) */
export type PayTo = { cbe: { name: string; number: string } | null; telebirr: { name: string; number: string } | null };

/** The deposit a paid event asks for */
export type DepositFacts = {
  /** birr */
  amount: number;
  percent: number;
  /** ISO time until when the places are held */
  payBy: string | null;
  accounts: PayTo;
  refundDaysBefore: number;
};

/** "Saturday 19 December 2026, 14:05" in Addis Ababa time, in the guest's language */
export function formatMoment(iso: string, lang: Lang): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return iso;
  const locale = lang === 'am' ? 'am-ET' : 'en-GB';
  const day = at.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Addis_Ababa' });
  const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Addis_Ababa' });
  return `${day}, ${time}`;
}

/** 1500 → "1,500 birr" / "1,500 ብር" */
export const birr = (amount: number, lang: Lang) => `${amount.toLocaleString('en-US')} ${lang === 'am' ? 'ብር' : 'birr'}`;

/** +251912345678 → 0912 345 678, the way people dial it in Ethiopia */
export const localPhone = (phone: string) => {
  const found = /^\+251(\d{3})(\d{3})(\d{3})$/.exec(phone);
  return found ? `0${found[1]} ${found[2]} ${found[3]}` : phone;
};

export type BookingFacts = {
  reference: string;
  name: string;
  phone: string;
  guests: number;
  eventName: string;
  eventDate: string;
  eventTime: string | null;
  partner: string | null;
  lang: Lang;
  /** a paid event: the deposit, while it is still to be paid */
  deposit?: DepositFacts | null;
  /** a paid event: the price per guest, and the deposit already paid */
  paid?: { pricePerGuest: number | null; amount: number } | null;
};

export type VisitFacts = {
  name: string;
  date: string;
  visitors: string;
  experiences: string[];
  lang: Lang;
};

export type MessageFacts = { name: string; message: string; lang: Lang };
