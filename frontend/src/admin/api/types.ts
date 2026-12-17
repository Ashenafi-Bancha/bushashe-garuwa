/** Shapes the API returns to the staff pages (see backend/src/modules). */

export type RequestStatus = 'new' | 'in_progress' | 'done' | 'archived';

export const STATUSES: RequestStatus[] = ['new', 'in_progress', 'done', 'archived'];

export const STATUS_LABELS: Record<RequestStatus, string> = {
  new: 'New',
  in_progress: 'In progress',
  done: 'Done',
  archived: 'Archived',
};

export type Page<T> = { items: T[]; page: number; pageSize: number; total: number };

export type ContactMessage = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  language: string;
  status: RequestStatus;
  createdAt: string;
};

export type VisitRequest = {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  date: string;
  visitors: string;
  experiences: string[];
  message: string | null;
  language: string;
  status: RequestStatus;
  createdAt: string;
};

export type Summary = {
  contact: { total: number; new: number; last7Days: number; handledToday: number };
  visits: { total: number; new: number; upcoming: number; handledToday: number };
  events: { total: number; upcoming: number; drafts: number };
  bookings: { total: number; pending: number; paymentsToCheck: number; awaitingPayment: number; guestsUpcoming: number; handledToday: number };
  media: { gallery: number; heroes: number; hidden: number };
  content: { edited: number; lastUpdatedAt: string | null };
  generatedAt: string;
};

export type AdminEvent = {
  id: number;
  date: string;
  time: string | null;
  category: 'food' | 'culture' | 'education' | 'music' | 'community';
  availability: 'open' | 'limited' | 'full';
  featured: boolean;
  published: boolean;
  photo: string | null;
  partner: string | null;
  bookable: boolean;
  capacity: number | null;
  /** birr per guest; null for a free event. A paid event asks guests for a deposit when they book */
  price: number | null;
  placesLeft?: number | null;
  translations: { en: { name: string; desc?: string }; am?: { name?: string; desc?: string }; wol?: { name?: string; desc?: string } };
  createdAt: string;
  updatedAt: string;
};

export type SaveEventInput = Omit<AdminEvent, 'id' | 'createdAt' | 'updatedAt' | 'placesLeft'>;

/**
 * A booking's life: pending (a free event: to call) or, for a paid event, awaiting
 * payment → payment sent (to check) → confirmed → attended, or cancelled (which frees the places)
 */
export type BookingStatus = 'pending' | 'awaiting_payment' | 'payment_sent' | 'confirmed' | 'attended' | 'cancelled';
export const BOOKING_STATUSES: BookingStatus[] = ['pending', 'awaiting_payment', 'payment_sent', 'confirmed', 'attended', 'cancelled'];
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'To call',
  awaiting_payment: 'Waiting for deposit',
  payment_sent: 'Payment to check',
  confirmed: 'Confirmed',
  attended: 'Came',
  cancelled: 'Cancelled',
};

export type Booking = {
  id: number;
  eventId: number;
  reference: string;
  eventDate?: string;
  eventName?: string;
  name: string;
  phone: string;
  email: string | null;
  guests: number;
  message: string | null;
  language: string;
  status: BookingStatus;
  /** the deposit asked for, in birr; null for a free event */
  amountDue: number | null;
  /** until when the places are held without the deposit */
  payBy: string | null;
  paymentMethod: 'cbe' | 'telebirr' | null;
  /** the transaction number the guest sent */
  paymentRef: string | null;
  paymentSentAt: string | null;
  /** staff's words when the payment was not found, or why the booking was released */
  paymentNote: string | null;
  hasReceipt: boolean;
  createdAt: string;
};

/** Where guests pay a deposit; a way left empty is not offered */
export type PaymentAccounts = {
  cbe: { name: string; number: string } | null;
  telebirr: { name: string; number: string } | null;
};

// ── Photos staff add: the gallery, and the pages' opening photos ──
export type MediaCaption = { title: string; desc: string };
export type MediaLang = 'en' | 'am' | 'wol';
export type MediaTranslations = { en: MediaCaption; am?: MediaCaption; wol?: MediaCaption };
export type GalleryCategory = 'grounds' | 'culture';

export const GALLERY_CATEGORY_LABELS: Record<GalleryCategory, string> = {
  grounds: 'Grounds & Nature',
  culture: 'Culture & Events',
};

export type MediaImage = {
  id: number;
  kind: 'gallery' | 'hero';
  /** hero only: the page it opens (see src/lib/heroSlots.ts) */
  slot: string | null;
  category: GalleryCategory | null;
  mime: string;
  width: number | null;
  height: number | null;
  /** size of the stored file, in bytes */
  size: number;
  translations: MediaTranslations;
  published: boolean;
  createdAt: string;
  updatedAt: string;
};

export type SaveMediaInput = { translations: MediaTranslations; category?: GalleryCategory; published: boolean };

export type ContentEntry = { key: string; lang: 'en' | 'am' | 'wol' | '*'; value: string; updatedAt: string };

// ── Staff accounts ──
/** owner: may add and manage staff; staff: everything else */
export type StaffRole = 'owner' | 'staff';

export const ROLE_LABELS: Record<StaffRole, string> = { owner: 'Owner', staff: 'Staff' };

/** The signed-in member of staff */
export type StaffUser = {
  id: number;
  email: string;
  name: string;
  role: StaffRole;
  /** signed in with a temporary password: they choose their own before anything else */
  mustChangePassword: boolean;
};

/** A member of staff in the owner's list */
export type StaffMember = StaffUser & { active: boolean; createdAt: string; lastLoginAt: string | null };

// ── Guests' reviews ──
export type ReviewWords = { en: string; am?: string; wol?: string };
export type Review = {
  id: number;
  name: string;
  origin: string | null;
  words: ReviewWords;
  rating: number | null;
  published: boolean;
  createdAt: string;
  updatedAt: string;
};
export type SaveReviewInput = { name: string; origin: string; words: ReviewWords; rating: number | null; published: boolean };

// ── The schedule: who is coming, day by day ──
export type ScheduledVisit = {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  visitors: string;
  experiences: string[];
  message: string | null;
  status: RequestStatus;
};
export type ScheduledBooking = { id: number; reference: string; name: string; phone: string; guests: number; status: BookingStatus };
export type ScheduledEvent = { id: number; name: string; time: string | null; published: boolean; capacity: number | null; guests: number; bookings: ScheduledBooking[] };
export type ScheduleDay = { date: string; visits: ScheduledVisit[]; events: ScheduledEvent[] };
export type Schedule = { from: string; to: string; days: ScheduleDay[] };

// ── Visitor statistics (backend/src/modules/stats) ──
export type StatsSummary = {
  days: number;
  from: string;
  to: string;
  totals: { visitors: number; views: number };
  today: { visitors: number; views: number };
  daily: { day: string; visitors: number; views: number }[];
  pages: { path: string; views: number; visitors: number }[];
  sources: { source: string; visitors: number }[];
  languages: { lang: string; visitors: number }[];
  devices: { device: 'phone' | 'tablet' | 'computer'; visitors: number }[];
};
