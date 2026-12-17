/**
 * Events staff created in the admin area (the twice-monthly cultural food
 * evening and anything else). These are the only dates the website shows:
 * when there are none, the pages say that the next dates will be announced.
 */
import { useCallback, useEffect, useState } from 'react';
import type { Lang } from '../i18n/config';
import { API_BASE, ApiError, apiEnabled } from './api';

export type EventCategory = 'food' | 'culture' | 'education' | 'music' | 'community';
export type EventAvailability = 'open' | 'limited' | 'full';

export type SiteEvent = {
  id: number;
  date: string;
  time: string | null;
  category: EventCategory;
  availability: EventAvailability;
  featured: boolean;
  published: boolean;
  photo: string | null;
  partner: string | null;
  bookable: boolean;
  /** how many guests fit, null when there is no limit */
  capacity: number | null;
  /** places still free, null when there is no limit */
  placesLeft: number | null;
  /** birr per guest; null for a free event. A paid event asks for a deposit when booking */
  price?: number | null;
  /** the part of the price paid when booking (30), or null when no deposit is asked */
  depositPercent?: number | null;
  translations: Partial<Record<Lang, { name?: string; desc?: string }>>;
};

/** The event's words in the visitor's language, falling back to English */
export function eventText(event: SiteEvent, lang: Lang) {
  const chosen = event.translations[lang];
  const english = event.translations.en;
  return {
    name: chosen?.name?.trim() || english?.name || '',
    desc: chosen?.desc?.trim() || english?.desc || '',
  };
}

/** `fresh` skips the browser's cached copy, for after a booking changes the places left */
export async function fetchEvents(fresh = false): Promise<SiteEvent[]> {
  if (!apiEnabled) return [];
  try {
    const res = await fetch(`${API_BASE}/v1/events`, {
      signal: AbortSignal.timeout(4000),
      cache: fresh ? 'no-store' : 'default',
    });
    if (!res.ok) return [];
    const json = await res.json();
    return (json?.data?.items ?? []) as SiteEvent[];
  } catch {
    return [];
  }
}

/** Upcoming events for the public pages; `events.length === 0` means none is announced yet. */
export function useSiteEvents() {
  const [events, setEvents] = useState<SiteEvent[]>([]);
  const [loaded, setLoaded] = useState(!apiEnabled);

  const reload = useCallback(async () => {
    const items = await fetchEvents(true);
    setEvents(items);
    setLoaded(true);
    return items;
  }, []);

  useEffect(() => {
    let current = true;
    void fetchEvents().then((items) => {
      if (!current) return;
      setEvents(items);
      setLoaded(true);
    });
    return () => {
      current = false;
    };
  }, []);

  return { events, loaded, reload };
}

export type BookingInput = {
  name: string;
  phone: string;
  email?: string;
  guests: number;
  message?: string;
  language: Lang;
  website?: string;
};

export type BookingStatus = 'pending' | 'awaiting_payment' | 'payment_sent' | 'confirmed' | 'attended' | 'cancelled';
export type PaymentMethod = 'cbe' | 'telebirr';
export type PaymentAccounts = {
  cbe: { name: string; number: string } | null;
  telebirr: { name: string; number: string } | null;
};

/** What a guest sees of their own booking (backend GuestBooking) */
export type GuestBooking = {
  reference: string;
  status: BookingStatus;
  name: string;
  guests: number;
  event: { id: number; date: string; time: string | null; translations: SiteEvent['translations'] } | null;
  /** null for a free event */
  payment: {
    amount: number;
    percent: number;
    pricePerGuest: number | null;
    payBy: string | null;
    method: PaymentMethod | null;
    transactionRef: string | null;
    sentAt: string | null;
    note: string | null;
    refundDaysBefore: number;
    accounts: PaymentAccounts | null;
  } | null;
};

export type BookingResult = { id: number | null; reference: string | null; received: true; placesLeft: number | null; booking: GuestBooking | null };

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch {
    throw new ApiError(0, 'network_error', 'Could not reach the server');
  }
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const error = json?.error ?? {};
    throw new ApiError(res.status, error.code ?? 'unknown', error.message ?? res.statusText, error.details ?? []);
  }
  return json?.data as T;
}

const postJson = <T>(path: string, body: unknown) =>
  send<T>(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Reserve places at an event */
export async function bookEvent(eventId: number, input: BookingInput): Promise<BookingResult | null> {
  if (!apiEnabled) return null;
  return (await postJson<BookingResult>(`/v1/events/${eventId}/bookings`, input)) ?? null;
}

/** A guest's own booking, by its number and the phone it was made with (in the body, never in the address) */
export function findBooking(reference: string, phone: string) {
  return postJson<GuestBooking>('/v1/events/bookings/find', { reference, phone });
}

/** The guest paid the deposit; with a receipt to follow, the answer carries the key to send it with */
export function reportPayment(input: { reference: string; phone: string; method: PaymentMethod; transactionRef: string; withReceipt: boolean }) {
  return postJson<{ guest: GuestBooking; receiptKey: string | null }>('/v1/events/bookings/payment', input);
}

/** The photo or PDF of the receipt; the body is the file itself */
export function sendReceipt(key: string, file: Blob) {
  return send<{ received: true }>(`/v1/events/bookings/receipt?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  });
}
