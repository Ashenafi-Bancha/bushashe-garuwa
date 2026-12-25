import type { ReactNode } from 'react';
import Avatar, { timeAgo } from './Avatar';
import { Icon, type IconName } from './icons';
import Sheet from './Sheet';
import { whatsappNumber } from './ui';

/**
 * Visits, bookings and messages on a phone: short rows, as in a phone's mail app,
 * and a sheet with everything about one of them and large buttons to answer.
 */

/** The white block the rows stand in */
export function RequestRows({ children }: { children: ReactNode }) {
  return <ul className="admin-card !p-0 overflow-hidden divide-y divide-[var(--a-border)]">{children}</ul>;
}

export function RequestRow({
  name,
  email,
  at,
  line,
  words,
  isNew,
  state,
  onOpen,
}: {
  name: string;
  email?: string | null;
  /** when it was sent */
  at: string;
  /** the fact that matters most: the day and the guests, the event */
  line?: ReactNode;
  /** the guest's own words, cut to a line or two */
  words?: string | null;
  isNew: boolean;
  /** the status, when it is not simply new */
  state?: ReactNode;
  onOpen: () => void;
}) {
  return (
    <li>
      <button type="button" onClick={onOpen} className="admin-row">
        <span className="relative flex-shrink-0">
          <Avatar name={name} email={email ?? ''} />
          {isNew && <span className="absolute -left-0.5 -top-0.5 w-3 h-3 rounded-full bg-[#C9973A] ring-2 ring-white" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className={`text-[15.5px] text-[var(--a-ink)] truncate ${isNew ? 'font-bold' : 'font-semibold'}`}>
              {name}
              {isNew && <span className="sr-only"> (new)</span>}
            </span>
            <span className={`text-[12px] whitespace-nowrap ${isNew ? 'font-semibold text-[#7A5210]' : 'text-[var(--a-muted)]'}`}>{timeAgo(at)}</span>
          </span>
          {line && <span className="block text-[13.5px] text-[#3C4740] truncate mt-0.5">{line}</span>}
          {words && <span className={`block text-[13.5px] text-[var(--a-muted)] leading-snug mt-0.5 ${line ? 'truncate' : 'line-clamp-2'}`}>{words}</span>}
          {state && <span className="block mt-1.5">{state}</span>}
        </span>
        <Icon name="chevronRight" className="w-4 h-4 text-[#C4C8C2] self-center" />
      </button>
    </li>
  );
}

export type SheetFact = { icon: IconName; label: string; value: ReactNode };

export function RequestSheet<S extends string>({
  open,
  onClose,
  title,
  name,
  email,
  phone,
  sub,
  subject,
  facts,
  words,
  children,
  status,
  statuses,
  onStatus,
  busy,
  onEdit,
  onDelete,
  editing,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  sub?: ReactNode;
  /** the subject of an email to the guest */
  subject: string;
  facts: SheetFact[];
  words?: string | null;
  /** anything more, like the deposit of a booking */
  children?: ReactNode;
  status: S;
  statuses: { value: S; label: string }[];
  onStatus: (status: S) => void;
  busy: boolean;
  onEdit?: () => void;
  onDelete: () => void;
  /** the form that takes the sheet's place while something is being changed */
  editing?: ReactNode;
}) {
  const greeting = encodeURIComponent(`Hello ${name.split(' ')[0] ?? name}, this is Bushaashe Garuwa. `);
  const reach = 'flex flex-col items-center justify-center gap-1.5 rounded-2xl min-h-[68px] text-[13px] font-semibold active:scale-[0.97] transition-transform';
  const ways = [phone, phone, email].filter(Boolean).length;
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      {editing ?? (
        <div className="space-y-4 pb-1">
          <div className="flex items-center gap-3.5">
            <Avatar name={name} email={email ?? ''} size="lg" />
            <div className="min-w-0">
              <div className="text-[18px] font-bold text-[var(--a-ink)] leading-tight">{name}</div>
              {sub && <div className="text-[13.5px] text-[var(--a-muted)] mt-0.5">{sub}</div>}
            </div>
          </div>

          {/* the usual way to answer: one tap */}
          {ways > 0 && (
            <div className={`grid gap-2 ${ways === 3 ? 'grid-cols-3' : ways === 2 ? 'grid-cols-2' : ''}`}>
              {phone && (
                <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className={`${reach} bg-[var(--a-brand)] text-white`}>
                  <Icon name="phone" />
                  Call
                </a>
              )}
              {phone && (
                <a href={`https://wa.me/${whatsappNumber(phone)}?text=${greeting}`} target="_blank" rel="noopener noreferrer" className={`${reach} bg-white border border-[var(--a-border)] text-[var(--a-brand)]`}>
                  <Icon name="chat" />
                  WhatsApp
                </a>
              )}
              {email && (
                <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} className={`${reach} ${phone ? 'bg-white border border-[var(--a-border)] text-[var(--a-brand)]' : 'bg-[var(--a-brand)] text-white'}`}>
                  <Icon name="mail" />
                  Email
                </a>
              )}
            </div>
          )}

          {words && <p className="rounded-2xl bg-white border border-[var(--a-border)] px-4 py-3.5 text-[15px] text-[var(--a-ink)] leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]">{words}</p>}

          {children}

          <dl className="rounded-2xl bg-white border border-[var(--a-border)] divide-y divide-[var(--a-border)]">
            {facts.map((fact) => (
              <div key={fact.label} className="flex items-center gap-3 px-4 py-3">
                <Icon name={fact.icon} className="w-[18px] h-[18px] text-[var(--a-brand)]" />
                <dt className="text-[13.5px] text-[var(--a-muted)]">{fact.label}</dt>
                <dd className="ml-auto text-right text-[14.5px] font-semibold text-[var(--a-ink)] min-w-0 [overflow-wrap:anywhere]">{fact.value}</dd>
              </div>
            ))}
          </dl>

          <fieldset disabled={busy}>
            <legend className="text-[13px] font-semibold text-[var(--a-muted)] mb-2">Where it stands</legend>
            <div className="grid grid-cols-2 gap-2">
              {statuses.map((s) => (
                <button key={s.value} type="button" aria-pressed={s.value === status} onClick={() => s.value !== status && onStatus(s.value)} className={`admin-choice ${s.value === status ? 'is-on' : ''}`}>
                  {s.value === status && <Icon name="check" className="w-4 h-4" />}
                  {s.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex justify-center gap-2 pt-1">
            {onEdit && (
              <button type="button" disabled={busy} onClick={onEdit} className="inline-flex items-center gap-2 px-4 h-11 text-[14px] font-semibold text-[var(--a-brand)] disabled:opacity-40">
                <Icon name="pencil" className="w-4 h-4" />
                Change details
              </button>
            )}
            <button type="button" disabled={busy} onClick={onDelete} className="inline-flex items-center gap-2 px-4 h-11 text-[14px] font-semibold text-[#C62828] disabled:opacity-40">
              <Icon name="trash" className="w-4 h-4" />
              Delete
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
