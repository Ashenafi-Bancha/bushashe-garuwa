import { useEffect, useState } from 'react';
import { ApiError } from '../../lib/api';
import { DEPOSIT_PERCENT, LIMITS, PAY_WITHIN_HOURS, REFUND_DAYS_BEFORE, checkAccountNumber, checkLine, checkPhone } from '../../lib/rules';
import { adminApi } from '../api/adminClient';
import type { PaymentAccounts } from '../api/types';
import { useAdminSession } from '../auth/AdminSession';
import { EditField, Notice, Panel, firstProblem } from '../components/ui';

type Form = { cbe: { name: string; number: string }; telebirr: { name: string; number: string } };

const toForm = (accounts: PaymentAccounts): Form => ({
  cbe: { name: accounts.cbe?.name ?? '', number: accounts.cbe?.number ?? '' },
  telebirr: { name: accounts.telebirr?.name ?? '', number: accounts.telebirr?.number ?? '' },
});

/**
 * Where guests pay the deposit of a paid event: the CBE account and the
 * telebirr number. Everyone sees them; only an owner changes them, since they
 * decide where the money goes. With neither written in, no deposit is asked.
 */
export default function PaymentsView() {
  const { token, isOwner } = useAdminSession();
  const [saved, setSaved] = useState<PaymentAccounts | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminApi
      .paymentAccounts(token)
      .then((accounts) => {
        setSaved(accounts);
        setForm(toForm(accounts));
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load the payment accounts'));
  }, [token]);

  const set = (way: keyof Form, part: 'name' | 'number', value: string) => {
    setDone('');
    setForm((current) => (current ? { ...current, [way]: { ...current[way], [part]: value } } : current));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    // the same rules as the API (src/lib/rules.ts)
    const line = (value: string) => checkLine(value, LIMITS.accountName, false) && { problem: checkLine(value, LIMITS.accountName, false)!, max: LIMITS.accountName };
    const problem = firstProblem([
      ['CBE account name', line(form.cbe.name)],
      ['CBE account number', checkAccountNumber(form.cbe.number, false)],
      ['CBE account number', form.cbe.name.trim() && !form.cbe.number.trim() ? 'required' : null],
      ['CBE account name', form.cbe.number.trim() && !form.cbe.name.trim() ? 'required' : null],
      ['telebirr name', line(form.telebirr.name)],
      ['telebirr number', checkPhone(form.telebirr.number, false)],
      ['telebirr number', form.telebirr.name.trim() && !form.telebirr.number.trim() ? 'required' : null],
      ['telebirr name', form.telebirr.number.trim() && !form.telebirr.name.trim() ? 'required' : null],
    ]);
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const accounts = await adminApi.savePaymentAccounts(token, form);
      setSaved(accounts);
      setForm(toForm(accounts));
      setDone(accounts.cbe || accounts.telebirr ? 'Saved. Guests who book a paid event now see these.' : 'Saved. With no account, paid events take bookings without a deposit.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const open = Boolean(saved?.cbe || saved?.telebirr);

  return (
    <div className="space-y-5 max-w-3xl">
      <Notice kind={open ? 'success' : 'info'}>
        {open
          ? `Deposits are on. Guests booking an event with a price pay ${DEPOSIT_PERCENT}% into these accounts within ${PAY_WITHIN_HOURS} hours and send the transaction number. You check each payment under Event bookings, "Payment to check". Refunds: when a guest cancels at least ${REFUND_DAYS_BEFORE} days before the event.`
          : `Deposits are off: write in the CBE account or the telebirr number (or both) to turn them on. Until then, events with a price take bookings without a deposit, as before.`}
      </Notice>
      {error && <Notice kind="error">{error}</Notice>}
      {done && <Notice kind="success">{done}</Notice>}
      {!form ? (
        <span className="admin-shimmer block h-64 rounded-2xl" />
      ) : (
        <Panel>
          <form onSubmit={save} noValidate className="space-y-6">
            <fieldset disabled={!isOwner || saving} className="space-y-6">
              <div>
                <h2 className="admin-h3 mb-3">Commercial Bank of Ethiopia</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <EditField label="Account number">
                    <input inputMode="numeric" autoComplete="off" maxLength={LIMITS.accountNumber} value={form.cbe.number} onChange={(e) => set('cbe', 'number', e.target.value)} className="admin-field font-mono" placeholder="1000…" />
                  </EditField>
                  <EditField label="In the name of">
                    <input autoComplete="off" maxLength={LIMITS.accountName} value={form.cbe.name} onChange={(e) => set('cbe', 'name', e.target.value)} className="admin-field" />
                  </EditField>
                </div>
              </div>
              <div>
                <h2 className="admin-h3 mb-3">telebirr</h2>
                <div className="grid sm:grid-cols-2 gap-3">
                  <EditField label="telebirr number">
                    <input type="tel" inputMode="tel" autoComplete="off" maxLength={LIMITS.phone} value={form.telebirr.number} onChange={(e) => set('telebirr', 'number', e.target.value)} className="admin-field font-mono" placeholder="09…" />
                  </EditField>
                  <EditField label="Name telebirr shows">
                    <input autoComplete="off" maxLength={LIMITS.accountName} value={form.telebirr.name} onChange={(e) => set('telebirr', 'name', e.target.value)} className="admin-field" />
                  </EditField>
                </div>
              </div>
              <p className="text-[13px] text-[var(--a-muted)]">
                Check every digit: guests send money to exactly what is written here. Leave both boxes of a way empty to stop offering it.
              </p>
            </fieldset>
            {isOwner ? (
              <button type="submit" disabled={saving} className="inline-flex admin-btn">
                {saving ? 'Saving…' : 'Save payment accounts'}
              </button>
            ) : (
              <p className="text-[13px] text-[var(--a-muted)]">Only an owner can change where the money goes.</p>
            )}
          </form>
        </Panel>
      )}
    </div>
  );
}
