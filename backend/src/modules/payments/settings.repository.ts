import type { Queryable } from '../../db/database.js';
import { NO_ACCOUNTS, type PaymentAccounts } from './payment.schema.js';

/** Settings staff change in the staff area, one row per kind */
export function settingsRepository(db: Queryable) {
  return {
    /** Where guests pay a deposit; nothing written in yet means no deposits are asked for */
    async paymentAccounts(): Promise<PaymentAccounts> {
      const [row] = await db.query<{ value: PaymentAccounts }>(`SELECT value FROM settings WHERE key = 'payment'`);
      return { ...NO_ACCOUNTS, ...row?.value };
    },

    async savePaymentAccounts(accounts: PaymentAccounts): Promise<PaymentAccounts> {
      await db.query(
        `INSERT INTO settings (key, value) VALUES ('payment', $1::text::jsonb)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [JSON.stringify(accounts)],
      );
      return accounts;
    },
  };
}
export type SettingsRepository = ReturnType<typeof settingsRepository>;
