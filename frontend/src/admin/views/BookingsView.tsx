import { useEffect, useState } from 'react';
import { GUESTS_MAX, LIMITS, checkEmail, checkName, checkPhone, checkText, checkWholeNumber, isRealDate } from '../../lib/rules';
import { adminApi } from '../api/adminClient';
import { BOOKING_STATUS_LABELS, type Booking, type BookingStatus } from '../api/types';
import { useAdminSession } from '../auth/AdminSession';
import Avatar, { timeAgo } from '../components/Avatar';
import { useAdminList } from '../components/useAdminList';
import {
  BookingStatusSelect,
  ContactActions,
  EditButtons,
  EditField,
  Fact,
  FilterChips,
  IconActions,
  ListSkeleton,
  Notice,
  firstProblem,
  Pager,
  SearchBox,
  useDebounced,
  whenLabel,
} from '../components/ui';

type Draft = { id: number; name: string; phone: string; email: string; guests: string; message: string };
type StatusFilter = BookingStatus | 'all';

const birr = (amount: number) => `${amount.toLocaleString('en-US')} birr`;
const moment = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Africa/Addis_Ababa' });

/** What a member of staff might write when the money is not in the account; they can change it */
const NOT_FOUND_NOTE = 'No payment with this transaction number reached our account. Please check the number on your receipt or SMS and send it again.';

/** The receipt a guest sent: a photo shown in place, a PDF opened in a new tab */
function Receipt({ bookingId }: { bookingId: number }) {
  const { token } = useAdminSession();
  const [file, setFile] = useState<{ url: string; mime: string } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let url = '';
    adminApi
      .receipt(token, bookingId)
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setFile({ url, mime: blob.type });
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not open the receipt'));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [token, bookingId]);
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!file) return <span className="admin-shimmer block h-40 rounded-xl" />;
  return file.mime === 'application/pdf' ? (
    <a href={file.url} target="_blank" rel="noreferrer" className="inline-flex admin-btn-quiet">Open the PDF receipt</a>
  ) : (
    <a href={file.url} target="_blank" rel="noreferrer" title="Open it full size">
      <img src={file.url} alt="The receipt the guest sent" className="max-h-[420px] w-auto rounded-xl border border-[var(--a-border)]" />
    </a>
  );
}

/** The deposit of a paid event: what was asked, what the guest sent, and the check */
function DepositPanel({
  booking,
  busy,
  onCheck,
}: {
  booking: Booking;
  busy: boolean;
  onCheck: (check: { decision: 'accept' } | { decision: 'reject'; note: string }) => void;
}) {
  const [showReceipt, setShowReceipt] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  if (booking.amountDue === null) return null;
  const toCheck = booking.status === 'payment_sent';
  return (
    <div className={`mt-3 rounded-xl px-3.5 py-3 ${toCheck ? 'bg-[#F6EBD3] ring-1 ring-[#C9973A]/50' : 'bg-[var(--a-bg)]'}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="text-[11px] font-bold text-[#7A5210] uppercase tracking-wider">Deposit</div>
        <div className="font-bold text-[15px] text-[var(--a-ink)]">{birr(booking.amountDue)}</div>
      </div>
      {booking.status === 'awaiting_payment' && booking.payBy && (
        <p className="text-[13px] text-[var(--a-muted)] mt-1">Not paid yet. The places are held until {moment(booking.payBy)}, then they go back to the event.</p>
      )}
      {booking.paymentNote && <p className="text-[13px] text-[var(--a-ink)] mt-1.5 italic">“{booking.paymentNote}”</p>}

      {toCheck && (
        <div className="mt-2 space-y-3">
          <div className="text-[14px] text-[var(--a-ink)]">
            Paid with <strong>{booking.paymentMethod === 'cbe' ? 'CBE' : 'telebirr'}</strong>
            {booking.paymentSentAt && <span className="text-[var(--a-muted)]"> · sent {moment(booking.paymentSentAt)}</span>}
          </div>
          <div className="font-mono text-[16px] font-bold tracking-wide text-[var(--a-ink)] select-all">{booking.paymentRef}</div>
          <p className="text-[13px] text-[var(--a-muted)]">
            Look for {birr(booking.amountDue)} with this transaction number in the {booking.paymentMethod === 'cbe' ? 'CBE account statement' : 'telebirr account'}, then answer below. The guest is emailed either way.
          </p>
          {booking.hasReceipt &&
            (showReceipt ? (
              <Receipt bookingId={booking.id} />
            ) : (
              <button type="button" onClick={() => setShowReceipt(true)} className="inline-flex admin-btn-quiet">
                Show the receipt
              </button>
            ))}
          {note === null ? (
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => onCheck({ decision: 'accept' })} className="inline-flex admin-btn">
                Payment received, confirm
              </button>
              <button type="button" disabled={busy} onClick={() => setNote(NOT_FOUND_NOTE)} className="inline-flex admin-btn-quiet">
                Not found
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-[var(--a-muted)] tracking-wider uppercase">What the guest will read</label>
              <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="admin-field resize-y" />
              <p className="text-[12px] text-[var(--a-faint)]">The guest gets 48 more hours to pay and send the number again.</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy || note.trim() === ''} onClick={() => onCheck({ decision: 'reject', note })} className="inline-flex admin-btn">
                  Send to the guest
                </button>
                <button type="button" onClick={() => setNote(null)} className="inline-flex admin-btn-quiet">Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Places reserved at events, newest first. */
export default function BookingsView({ pendingCount, toCheckCount }: { pendingCount?: number; toCheckCount?: number }) {
  const { token } = useAdminSession();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim());
  const [draft, setDraft] = useState<Draft | null>(null);
  const { page, setPage, data, error, loading, busyId, changeStatus, act } = useAdminList<Booking>(
    (p) => adminApi.bookings(token, p, query, undefined, status === 'all' ? undefined : status),
    (id, next) => adminApi.setBookingStatus(token, id, next),
    [query, status],
  );

  const [formError, setFormError] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    // the same rules as the API (src/lib/rules.ts); the API also checks the event has room
    const guestsProblem = checkWholeNumber(draft.guests, 1, GUESTS_MAX);
    const problem = firstProblem([
      ['Name', checkName(draft.name)],
      ['Phone', checkPhone(draft.phone)],
      ['Email', checkEmail(draft.email, false)],
      ['Guests', guestsProblem && { problem: guestsProblem, min: 1, max: GUESTS_MAX }],
      ['Note', checkText(draft.message, LIMITS.bookingMessage, false) && { problem: 'tooLong', max: LIMITS.bookingMessage }],
    ]);
    setFormError(problem);
    if (problem) return;
    const { id, guests, ...values } = draft;
    if (await act(id, () => adminApi.updateBooking(token, id, { ...values, guests: Number(guests) }), 'Could not save the changes', 'Booking saved')) setDraft(null);
  };

  const remove = (booking: Booking) => {
    if (!confirm(`Delete booking ${booking.reference} (${booking.name})? Its places go back to the event. This cannot be undone.`)) return;
    void act(booking.id, () => adminApi.deleteBooking(token, booking.id), 'Could not delete the booking', 'Booking deleted');
  };

  const nothing = query ? `Nothing matches "${query}".` : status !== 'all' ? `No bookings marked "${BOOKING_STATUS_LABELS[status]}".` : 'No bookings yet.';

  return (
    <div className="space-y-4">
      <SearchBox
        value={search}
        onChange={(value) => {
          setPage(1);
          setSearch(value);
        }}
        placeholder="Search by booking number (BG-…), name, phone or transaction number"
      />
      <FilterChips<StatusFilter>
        options={[
          { value: 'all', label: 'All' },
          { value: 'payment_sent', label: BOOKING_STATUS_LABELS.payment_sent, count: toCheckCount },
          { value: 'pending', label: BOOKING_STATUS_LABELS.pending, count: pendingCount },
          { value: 'awaiting_payment', label: BOOKING_STATUS_LABELS.awaiting_payment },
          { value: 'confirmed', label: BOOKING_STATUS_LABELS.confirmed },
          { value: 'attended', label: BOOKING_STATUS_LABELS.attended },
          { value: 'cancelled', label: BOOKING_STATUS_LABELS.cancelled },
        ]}
        value={status}
        onChange={(value) => {
          setPage(1);
          setStatus(value);
        }}
      />

      {error && <Notice kind="error">{error}</Notice>}
      {loading && !data && <ListSkeleton />}
      {data?.total === 0 && !error && <Notice>{nothing}</Notice>}

      {data && data.total > 0 && (
        <>
          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
            {data.items.map((booking) => (
              <li key={booking.id} className={`admin-card !p-4 sm:!p-5 ${booking.status === 'pending' || booking.status === 'payment_sent' ? 'admin-card-new' : ''}`}>
                <div className="flex items-start gap-3">
                  <Avatar name={booking.name} />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-[15px] text-[var(--a-ink)] leading-tight truncate">{booking.name}</h3>
                    <div className="text-[13px] text-[var(--a-muted)] truncate mt-0.5">
                      <span className="font-mono font-semibold text-[#7A5210]">{booking.reference}</span> · {booking.phone}
                    </div>
                  </div>
                  <BookingStatusSelect status={booking.status} busy={busyId === booking.id} onChange={(next) => changeStatus(booking.id, next)} />
                </div>

                <div className="mt-3 rounded-xl bg-[var(--a-bg)] px-3.5 py-2.5">
                  <div className="text-[11px] font-bold text-[#1B4A2D] uppercase tracking-wider">Event</div>
                  <div className="font-bold text-[14px] text-[var(--a-ink)] mt-0.5">{booking.eventName}</div>
                  {booking.eventDate && <div className="text-[13px] text-[var(--a-muted)]">{whenLabel(booking.eventDate)}</div>}
                </div>

                <div className="flex flex-wrap gap-2 mt-3">
                  <Fact icon="guests" tone="strong">
                    {booking.guests} {booking.guests === 1 ? 'guest' : 'guests'}
                  </Fact>
                  {booking.email && <Fact icon="mail">{booking.email}</Fact>}
                </div>

                <DepositPanel
                  booking={booking}
                  busy={busyId === booking.id}
                  onCheck={(check) =>
                    void act(booking.id, () => adminApi.checkPayment(token, booking.id, check), check.decision === 'accept' ? 'Could not confirm the booking' : 'Could not send the answer', check.decision === 'accept' ? 'Payment received: the booking is confirmed' : 'The guest is told the payment was not found')
                  }
                />

                {booking.message && <p className="mt-3 border-l-2 border-[var(--a-border)] pl-3 text-[14px] text-[#3C4740] leading-relaxed whitespace-pre-line">{booking.message}</p>}
                <div className="text-[11px] text-[var(--a-faint)] mt-2.5">Booked {timeAgo(booking.createdAt)}</div>

                {draft?.id === booking.id ? (
                  <form onSubmit={save} noValidate className="mt-4 rounded-2xl bg-[var(--a-bg)] p-4 sm:p-5 space-y-3">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <EditField label="Name">
                        <input required maxLength={LIMITS.name} autoComplete="off" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="admin-field" />
                      </EditField>
                      <EditField label="Phone">
                        <input required type="tel" inputMode="tel" maxLength={LIMITS.phone} value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className="admin-field" />
                      </EditField>
                      <EditField label="Email">
                        <input type="email" inputMode="email" maxLength={LIMITS.email} value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className="admin-field" />
                      </EditField>
                      <EditField label="Guests">
                        <input required inputMode="numeric" autoComplete="off" maxLength={5} value={draft.guests} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft({ ...draft, guests: e.target.value })} className="admin-field" />
                      </EditField>
                    </div>
                    <EditField label="Note">
                      <textarea rows={3} maxLength={LIMITS.bookingMessage} value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} className="admin-field resize-y" />
                    </EditField>
                    {formError && <Notice kind="error">{formError}</Notice>}
                    <EditButtons busy={busyId === booking.id} onCancel={() => { setDraft(null); setFormError(''); }} />
                  </form>
                ) : (
                  <ContactActions name={booking.name} phone={booking.phone} email={booking.email} subject={`Your booking at Bushaashe Garuwa (${booking.reference})`}>
                    <IconActions
                      busy={busyId === booking.id}
                      onEdit={() => setDraft({ id: booking.id, name: booking.name, phone: booking.phone, email: booking.email ?? '', guests: String(booking.guests), message: booking.message ?? '' })}
                      onDelete={() => remove(booking)}
                    />
                  </ContactActions>
                )}
              </li>
            ))}
          </ul>
          <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
        </>
      )}
    </div>
  );
}
