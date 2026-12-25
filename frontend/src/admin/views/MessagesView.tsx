import { useState } from 'react';
import { adminApi } from '../api/adminClient';
import { STATUSES, STATUS_LABELS, type ContactMessage, type RequestStatus } from '../api/types';
import { useAdminSession } from '../auth/AdminSession';
import Avatar, { timeAgo } from '../components/Avatar';
import { ask } from '../components/Confirm';
import { RequestRow, RequestRows, RequestSheet } from '../components/Requests';
import { useAdminList } from '../components/useAdminList';
import { usePhone } from '../components/usePhone';
import { ContactActions, EmptyState, Fact, FilterChips, IconActions, ListSkeleton, Notice, Pager, SearchBox, StatusPill, StatusSelect, useDebounced } from '../components/ui';

type StatusFilter = RequestStatus | 'all';
const LANGUAGES: Record<string, string> = { en: 'English', am: 'Amharic', wol: 'Wolaytta' };

/** Messages sent from the Contact page. */
export default function MessagesView({ newCount, focus }: { newCount?: number; /** a message to open at once (phones), chosen on Home */ focus?: number }) {
  const { token } = useAdminSession();
  const [status, setStatus] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim());
  const { page, setPage, data, error, loading, busyId, changeStatus, act } = useAdminList<ContactMessage>(
    (p) => adminApi.messages(token, p, query, status === 'all' ? undefined : status),
    (id, next) => adminApi.setMessageStatus(token, id, next),
    [query, status],
  );

  const remove = async (message: ContactMessage) => {
    if (!(await ask({ title: `Delete the message from ${message.name}?` }))) return;
    void act(message.id, () => adminApi.deleteMessage(token, message.id), 'Could not delete the message', 'Message deleted');
  };

  // phones: the message whose sheet is open
  const phone = usePhone();
  const [openId, setOpenId] = useState<number | null>(focus ?? null);
  const opened = phone ? data?.items.find((message) => message.id === openId) : undefined;

  const nothing = query ? `Nothing matches "${query}".` : status !== 'all' ? `No ${STATUS_LABELS[status].toLowerCase()} messages.` : 'No messages yet.';

  return (
    <div className="space-y-4">
      <SearchBox
        value={search}
        onChange={(value) => {
          setPage(1);
          setSearch(value);
        }}
        placeholder="Name, email, phone or words"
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

      {error && <Notice kind="error">{error}</Notice>}
      {loading && !data && <ListSkeleton />}
      {data?.total === 0 && !error && <EmptyState icon="messages" title={nothing}>{!query && status === 'all' ? 'Messages from the Contact page appear here.' : undefined}</EmptyState>}

      {data && data.total > 0 && (
        <>
          {phone ? (
            <RequestRows>
              {data.items.map((message) => (
                <RequestRow
                  key={message.id}
                  name={message.name}
                  email={message.email}
                  at={message.createdAt}
                  isNew={message.status === 'new'}
                  words={message.message}
                  state={message.status !== 'new' && <StatusPill status={message.status} />}
                  onOpen={() => setOpenId(message.id)}
                />
              ))}
            </RequestRows>
          ) : (
          <ul className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
            {data.items.map((message) => (
              <li key={message.id} className={`admin-card !p-4 sm:!p-5 ${message.status === 'new' ? 'admin-card-new' : ''}`}>
                <div className="flex items-start gap-3">
                  <Avatar name={message.name} email={message.email} />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-[15px] text-[var(--a-ink)] leading-tight truncate">{message.name}</h3>
                    <div className="text-[13px] text-[var(--a-muted)] truncate mt-0.5">{timeAgo(message.createdAt)}</div>
                  </div>
                  <StatusSelect status={message.status} busy={busyId === message.id} onChange={(next) => changeStatus(message.id, next)} />
                </div>

                <p className="mt-3 text-[14.5px] text-[var(--a-ink)] leading-relaxed whitespace-pre-line">{message.message}</p>

                <div className="flex flex-wrap gap-2 mt-3">
                  <Fact icon="mail">{message.email}</Fact>
                  {message.phone && <Fact icon="phone">{message.phone}</Fact>}
                  <Fact icon="text">{LANGUAGES[message.language] ?? message.language}</Fact>
                </div>

                {/* a visitor's own words are kept as written: a message can be deleted, not rewritten */}
                <ContactActions name={message.name} phone={message.phone} email={message.email} subject="Re: your message to Bushaashe Garuwa">
                  <IconActions busy={busyId === message.id} onDelete={() => remove(message)} />
                </ContactActions>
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
          onClose={() => setOpenId(null)}
          title="Message"
          name={opened.name}
          email={opened.email}
          phone={opened.phone}
          sub={`Sent ${timeAgo(opened.createdAt)}`}
          subject="Re: your message to Bushaashe Garuwa"
          words={opened.message}
          facts={[
            { icon: 'mail', label: 'Email', value: opened.email },
            ...(opened.phone ? [{ icon: 'phone' as const, label: 'Phone', value: opened.phone }] : []),
            { icon: 'text', label: 'Language', value: LANGUAGES[opened.language] ?? opened.language },
          ]}
          status={opened.status}
          statuses={STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))}
          onStatus={(next) => void changeStatus(opened.id, next)}
          busy={busyId === opened.id}
          onDelete={() => void remove(opened)}
        />
      )}
    </div>
  );
}
