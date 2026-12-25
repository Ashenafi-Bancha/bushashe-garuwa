import { useState } from 'react';
import { LIMITS, OLD_GROUP_SIZES, VISITORS_MAX, checkEmail, checkName, checkPhone, checkText, checkWholeNumber, isRealDate } from '../../lib/rules';
import { adminApi } from '../api/adminClient';
import { STATUSES, STATUS_LABELS, type RequestStatus, type VisitRequest } from '../api/types';
import { useAdminSession } from '../auth/AdminSession';
import Avatar, { timeAgo } from '../components/Avatar';
import { ask } from '../components/Confirm';
import { RequestRow, RequestRows, RequestSheet } from '../components/Requests';
import { useAdminList } from '../components/useAdminList';
import { usePhone } from '../components/usePhone';
import {
  ContactActions,
  EditButtons,
  EditField,
  Fact,
  FilterChips,
  IconActions,
  ListSkeleton,
  EmptyState,
  Notice,
  firstProblem,
  Pager,
  SearchBox,
  Segmented,
  StatusPill,
  StatusSelect,
  useDebounced,
  whenLabel,
} from '../components/ui';

type Draft = { id: number; name: string; phone: string; email: string; date: string; visitors: string; message: string };
type StatusFilter = RequestStatus | 'all';

/** What visitors ticked on the Plan Your Visit form, in words */
const EXPERIENCES: Record<string, string> = {
  heritage: 'Heritage tour',
  cultural: 'Cultural experience',
  food: 'Traditional food',
  restaurant: 'Restaurant',
  guesthouse: 'Guest house',
  group: 'Group visit',
  education: 'School / education',
  meeting: 'Meeting hall',
};

const guests = (visit: VisitRequest) => `${visit.visitors} ${visit.visitors === '1' ? 'guest' : 'guests'}`;

/** Requests sent from the Plan Your Visit page. */
export default function VisitsView({ newCount, focus }: { newCount?: number; /** a request to open at once (phones), chosen on Home */ focus?: number }) {
  const { token } = useAdminSession();
  const [when, setWhen] = useState<'upcoming' | 'all'>('upcoming');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim());
  const [draft, setDraft] = useState<Draft | null>(null);
  const { page, setPage, data, error, loading, busyId, changeStatus, act } = useAdminList<VisitRequest>(
    (p) => adminApi.visits(token, p, { upcoming: when === 'upcoming', search: query, status: status === 'all' ? undefined : status }),
    (id, next) => adminApi.setVisitStatus(token, id, next),
    [when, status, query],
  );

  const [formError, setFormError] = useState('');
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    // the same rules as the API (src/lib/rules.ts)
    const guests = checkWholeNumber(draft.visitors, 1, VISITORS_MAX);
    const problem = firstProblem([
      ['Name', checkName(draft.name)],
      ['Phone', checkPhone(draft.phone)],
      ['Email', checkEmail(draft.email, false)],
      ['Visit date', draft.date === '' ? 'required' : isRealDate(draft.date) ? null : 'date'],
      ['Guests', OLD_GROUP_SIZES.includes(draft.visitors) ? null : guests && { problem: guests, min: 1, max: VISITORS_MAX }],
      ['Note', checkText(draft.message, LIMITS.visitMessage, false) && { problem: 'tooLong', max: LIMITS.visitMessage }],
    ]);
    setFormError(problem);
    if (problem) return;
    const { id, ...values } = draft;
    if (await act(id, () => adminApi.updateVisit(token, id, values), 'Could not save the changes', 'Visit request saved')) setDraft(null);
  };

  const remove = async (visit: VisitRequest) => {
    if (!(await ask({ title: `Delete the request from ${visit.name}?` }))) return;
    void act(visit.id, () => adminApi.deleteVisit(token, visit.id), 'Could not delete the request', 'Visit request deleted');
  };

  const edit = (visit: VisitRequest) =>
    setDraft({ id: visit.id, name: visit.name, phone: visit.phone, email: visit.email ?? '', date: visit.date, visitors: visit.visitors, message: visit.message ?? '' });

  /** The same form in the card (computers) and in the sheet (phones) */
  const editForm = (draft: Draft) => (
    <form onSubmit={save} noValidate className="sm:mt-4 rounded-2xl sm:bg-[var(--a-bg)] sm:p-5 space-y-3">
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
        <EditField label="Visit date">
          <input required type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="admin-field" />
        </EditField>
        <EditField label="Guests">
          <input required inputMode="numeric" autoComplete="off" maxLength={5} value={draft.visitors} onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft({ ...draft, visitors: e.target.value })} className="admin-field" />
          {OLD_GROUP_SIZES.includes(draft.visitors) && <p className="text-[12px] text-[var(--a-faint)] mt-1">Asked as a range. Write the exact number when you know it.</p>}
        </EditField>
      </div>
      <EditField label="Note">
        <textarea rows={3} maxLength={LIMITS.visitMessage} value={draft.message} onChange={(e) => setDraft({ ...draft, message: e.target.value })} className="admin-field resize-y" />
      </EditField>
      {formError && <Notice kind="error">{formError}</Notice>}
      <EditButtons busy={busyId === draft.id} onCancel={() => { setDraft(null); setFormError(''); }} />
    </form>
  );

  // phones: the request whose sheet is open
  const phone = usePhone();
  const [openId, setOpenId] = useState<number | null>(focus ?? null);
  const opened = phone ? data?.items.find((visit) => visit.id === openId) : undefined;

  const nothing = query
    ? `Nothing matches "${query}".`
    : status !== 'all'
      ? `No ${STATUS_LABELS[status].toLowerCase()} requests${when === 'upcoming' ? ' coming up' : ''}.`
      : when === 'upcoming'
        ? 'No upcoming visits.'
        : 'No visit requests yet.';

  return (
    <div className="space-y-4">
      <SearchBox
        value={search}
        onChange={(value) => {
          setPage(1);
          setSearch(value);
        }}
        placeholder="Name, phone, email or note"
      />
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <Segmented
          options={[
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'all', label: 'All dates' },
          ]}
          value={when}
          onChange={(value) => {
            setPage(1);
            setWhen(value);
          }}
        />
        <FilterChips<StatusFilter>
          options={[
            { value: 'all', label: 'All' },
            { value: 'new', label: 'New', count: newCount },
            { value: 'in_progress', label: 'In progress' },
            { value: 'done', label: 'Done' },
            { value: 'archived', label: 'Archived' },
          ]}
          value={status}
          onChange={(value) => {
            setPage(1);
            setStatus(value);
          }}
        />
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {loading && !data && <ListSkeleton />}
      {data?.total === 0 && !error && <EmptyState icon="visits" title={nothing}>{!query && status === 'all' ? 'New requests from the website appear here.' : undefined}</EmptyState>}

      {data && data.total > 0 && (
        <>
          {phone ? (
            <RequestRows>
              {data.items.map((visit) => (
                <RequestRow
                  key={visit.id}
                  name={visit.name}
                  email={visit.email}
                  at={visit.createdAt}
                  isNew={visit.status === 'new'}
                  line={`${whenLabel(visit.date)} · ${guests(visit)}`}
                  words={visit.message}
                  state={visit.status !== 'new' && <StatusPill status={visit.status} />}
                  onOpen={() => setOpenId(visit.id)}
                />
              ))}
            </RequestRows>
          ) : (
          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
            {data.items.map((visit) => (
              <li key={visit.id} className={`admin-card !p-4 sm:!p-5 ${visit.status === 'new' ? 'admin-card-new' : ''}`}>
                <div className="flex items-start gap-3">
                  <Avatar name={visit.name} />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-[15px] text-[var(--a-ink)] leading-tight truncate">{visit.name}</h3>
                    <div className="text-[13px] text-[var(--a-muted)] truncate mt-0.5">
                      {visit.phone}
                      {visit.email ? ` · ${visit.email}` : ''}
                    </div>
                  </div>
                  <StatusSelect status={visit.status} busy={busyId === visit.id} onChange={(next) => changeStatus(visit.id, next)} />
                </div>

                <div className="flex flex-wrap gap-1.5 mt-3">
                  <Fact icon="events" tone="strong">{whenLabel(visit.date)}</Fact>
                  <Fact icon="guests">
                    {visit.visitors} {visit.visitors === '1' ? 'guest' : 'guests'}
                  </Fact>
                  {visit.experiences.map((experience) => (
                    <Fact key={experience} icon="sparkle">{EXPERIENCES[experience] ?? experience}</Fact>
                  ))}
                </div>

                {visit.message && <p className="mt-3 border-l-2 border-[var(--a-border)] pl-3 text-[14px] text-[#3C4740] leading-relaxed whitespace-pre-line">{visit.message}</p>}
                <div className="text-[12px] text-[var(--a-faint)] mt-2.5">Asked {timeAgo(visit.createdAt)}</div>

                {draft?.id === visit.id ? (
                  editForm(draft)
                ) : (
                  <ContactActions name={visit.name} phone={visit.phone} email={visit.email} subject="Your visit to Bushaashe Garuwa">
                    <IconActions
                      busy={busyId === visit.id}
                      onEdit={() => edit(visit)}
                      onDelete={() => remove(visit)}
                    />
                  </ContactActions>
                )}
              </li>
            ))}
          </ul>
          )}
          <Pager page={page} pageSize={data.pageSize} total={data.total} onPage={setPage} />
        </>
      )}

      {opened && (
        <RequestSheet<RequestStatus>
          open
          onClose={() => {
            setOpenId(null);
            setDraft(null);
            setFormError('');
          }}
          title={draft?.id === opened.id ? 'Change details' : 'Visit request'}
          name={opened.name}
          email={opened.email}
          phone={opened.phone}
          sub={`Asked ${timeAgo(opened.createdAt)}`}
          subject="Your visit to Bushaashe Garuwa"
          words={opened.message}
          facts={[
            { icon: 'events', label: 'Coming', value: whenLabel(opened.date) },
            { icon: 'guests', label: 'Guests', value: opened.visitors },
            ...(opened.experiences.length > 0 ? [{ icon: 'sparkle' as const, label: 'Would like', value: opened.experiences.map((e) => EXPERIENCES[e] ?? e).join(', ') }] : []),
            { icon: 'phone', label: 'Phone', value: opened.phone },
            ...(opened.email ? [{ icon: 'mail' as const, label: 'Email', value: opened.email }] : []),
          ]}
          status={opened.status}
          statuses={STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
          onStatus={(next) => void changeStatus(opened.id, next)}
          busy={busyId === opened.id}
          onEdit={() => edit(opened)}
          onDelete={() => void remove(opened)}
          editing={draft?.id === opened.id ? editForm(draft) : undefined}
        />
      )}
    </div>
  );
}
