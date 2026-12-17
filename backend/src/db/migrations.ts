/**
 * Database changes for PostgreSQL, applied in order and exactly once each.
 * To change the database, add a new entry at the end; never edit one that has already run.
 */
export const migrations: { id: number; name: string; sql: string }[] = [
  {
    id: 1,
    name: 'contact messages, visit requests, website content, events and bookings',
    sql: `
      CREATE TABLE contact_messages (
        id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name        TEXT        NOT NULL,
        email       TEXT        NOT NULL,
        phone       TEXT,
        message     TEXT        NOT NULL,
        language    TEXT        NOT NULL DEFAULT 'en',
        status      TEXT        NOT NULL DEFAULT 'new',
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        handled_at  TIMESTAMPTZ
      );
      CREATE INDEX idx_contact_messages_created ON contact_messages (created_at DESC);

      CREATE TABLE visit_requests (
        id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name         TEXT        NOT NULL,
        phone        TEXT        NOT NULL,
        email        TEXT,
        visit_date   DATE        NOT NULL,
        visitors     TEXT        NOT NULL,
        experiences  JSONB       NOT NULL DEFAULT '[]',
        message      TEXT,
        language     TEXT        NOT NULL DEFAULT 'en',
        status       TEXT        NOT NULL DEFAULT 'new',
        created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
        handled_at   TIMESTAMPTZ
      );
      CREATE INDEX idx_visit_requests_date ON visit_requests (visit_date);

      CREATE TABLE content_entries (
        key         TEXT        NOT NULL,
        lang        TEXT        NOT NULL,
        value       TEXT        NOT NULL,
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (key, lang)
      );

      CREATE TABLE events (
        id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        event_date    DATE        NOT NULL,
        event_time    TEXT,
        category      TEXT        NOT NULL,
        availability  TEXT        NOT NULL DEFAULT 'open',
        featured      BOOLEAN     NOT NULL DEFAULT false,
        published     BOOLEAN     NOT NULL DEFAULT true,
        photo         TEXT,
        partner       TEXT,
        bookable      BOOLEAN     NOT NULL DEFAULT false,
        -- how many guests the event can take; NULL means no limit
        capacity      INTEGER,
        translations  JSONB       NOT NULL,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_events_date ON events (event_date);

      -- bookings have their own life: pending -> confirmed -> attended, or cancelled
      CREATE TABLE event_bookings (
        id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        event_id    INTEGER     NOT NULL REFERENCES events (id) ON DELETE CASCADE,
        -- a short code the guest can quote, e.g. BG-7K3Q
        reference   TEXT        NOT NULL UNIQUE,
        name        TEXT        NOT NULL,
        phone       TEXT        NOT NULL,
        email       TEXT,
        guests      INTEGER     NOT NULL DEFAULT 1,
        message     TEXT,
        language    TEXT        NOT NULL DEFAULT 'en',
        status      TEXT        NOT NULL DEFAULT 'pending',
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        handled_at  TIMESTAMPTZ
      );
      CREATE INDEX idx_event_bookings_event ON event_bookings (event_id, created_at DESC);
    `,
  },
  {
    id: 2,
    name: 'staff accounts and sign-in sessions',
    sql: `
      CREATE TABLE staff_users (
        id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        -- always stored in lower case
        email          TEXT        NOT NULL UNIQUE,
        -- a salted scrypt hash; the password itself is never stored
        password_hash  TEXT        NOT NULL,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_login_at  TIMESTAMPTZ
      );

      CREATE TABLE staff_sessions (
        -- a hash of the token the browser holds, so this table alone cannot be used to sign in
        token_hash  TEXT        PRIMARY KEY,
        user_id     INTEGER     NOT NULL REFERENCES staff_users (id) ON DELETE CASCADE,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at  TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX idx_staff_sessions_user ON staff_sessions (user_id);
    `,
  },
  {
    id: 3,
    name: 'photos added by staff: the gallery and the opening photos of the pages',
    sql: `
      CREATE TABLE media_images (
        id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        -- 'gallery': a photo on the Gallery page; 'hero': the opening photo of a page
        kind          TEXT        NOT NULL,
        -- hero only: the page it opens (home, heritage, visit, ...)
        slot          TEXT,
        -- gallery only: the filter it is listed under (grounds, culture)
        category      TEXT,
        mime          TEXT        NOT NULL,
        width         INTEGER,
        height        INTEGER,
        -- the photograph itself
        bytes         BYTEA       NOT NULL,
        -- heading and description per language: { "en": { "title": "", "desc": "" }, "am": { ... } }
        translations  JSONB       NOT NULL DEFAULT '{"en":{"title":"","desc":""}}',
        -- hidden until staff give it a heading
        published     BOOLEAN     NOT NULL DEFAULT false,
        created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX idx_media_images_kind ON media_images (kind, slot);
    `,
  },
  {
    id: 4,
    name: 'Wolaytta is stored under the code "wol" instead of "wal"',
    sql: `
      UPDATE contact_messages SET language = 'wol' WHERE language = 'wal';
      UPDATE visit_requests   SET language = 'wol' WHERE language = 'wal';
      UPDATE event_bookings   SET language = 'wol' WHERE language = 'wal';
      -- an edit already saved under "wol" wins; the old row is then dropped
      DELETE FROM content_entries old
       WHERE old.lang = 'wal' AND EXISTS (SELECT 1 FROM content_entries new WHERE new.key = old.key AND new.lang = 'wol');
      UPDATE content_entries SET lang = 'wol' WHERE lang = 'wal';
      UPDATE events
         SET translations = (translations - 'wal') || jsonb_build_object('wol', translations -> 'wal')
       WHERE jsonb_exists(translations, 'wal');
      UPDATE media_images
         SET translations = (translations - 'wal') || jsonb_build_object('wol', translations -> 'wal')
       WHERE jsonb_exists(translations, 'wal');
    `,
  },
  {
    id: 5,
    name: 'staff accounts get a name, a role, an on/off switch and a first-sign-in password change',
    sql: `
      ALTER TABLE staff_users ADD COLUMN name TEXT NOT NULL DEFAULT '';
      -- owner: may add and manage staff; staff: everything else
      ALTER TABLE staff_users ADD COLUMN role TEXT NOT NULL DEFAULT 'staff' CHECK (role IN ('owner', 'staff'));
      -- a switched-off account cannot sign in, but its history stays
      ALTER TABLE staff_users ADD COLUMN active BOOLEAN NOT NULL DEFAULT true;
      -- set when an owner gives a temporary password: the person chooses their own at first sign-in
      ALTER TABLE staff_users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT false;
      -- a hash of the ADMIN_PASSWORD setting last applied, so a password changed in the staff area
      -- is kept until the setting itself is changed
      ALTER TABLE staff_users ADD COLUMN seed_hash TEXT;
      -- the accounts made so far came from the settings: they are the owners
      UPDATE staff_users SET role = 'owner';
    `,
  },
  {
    id: 6,
    name: 'guests reviews, added by staff and shown on the website',
    sql: `
      CREATE TABLE reviews (
        id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        name        TEXT        NOT NULL,
        -- where the guest came from: a town, a country, a school
        origin      TEXT,
        -- the guest's words per language: { "en": "...", "am": "...", "wol": "..." }
        words       JSONB       NOT NULL,
        -- 1 to 5 stars, or none
        rating      INTEGER     CHECK (rating BETWEEN 1 AND 5),
        published   BOOLEAN     NOT NULL DEFAULT true,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `,
  },
  {
    id: 7,
    name: 'visitor statistics: one row per page opened, without cookies or addresses',
    sql: `
      CREATE TABLE page_views (
        id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        viewed_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
        -- the day in Ethiopia
        day        DATE        NOT NULL,
        path       TEXT        NOT NULL,
        lang       TEXT        NOT NULL,
        -- where the visit came from: direct, google, facebook, telegram, qr... or another site's name
        source     TEXT        NOT NULL,
        device     TEXT        NOT NULL CHECK (device IN ('phone', 'tablet', 'computer')),
        -- a code that tells visitors apart for one day only (see modules/stats/stats.service.ts)
        visitor    TEXT        NOT NULL
      );
      CREATE INDEX page_views_by_day ON page_views (day);
    `,
  },
  {
    id: 8,
    name: 'a deposit for paid events: the price per guest, the payment a guest reports, the receipt, and where to pay',
    sql: `
      -- birr per guest; none for a free event
      ALTER TABLE events ADD COLUMN price INTEGER CHECK (price IS NULL OR price > 0);

      -- a booking of a paid event waits for its deposit: awaiting_payment -> payment_sent -> confirmed
      -- the deposit asked for, in birr, and until when the places are held without it
      ALTER TABLE event_bookings ADD COLUMN amount_due INTEGER;
      ALTER TABLE event_bookings ADD COLUMN pay_by TIMESTAMPTZ;
      -- what the guest reported: 'cbe' or 'telebirr', and the transaction number (FT..., or telebirr's)
      ALTER TABLE event_bookings ADD COLUMN payment_method TEXT;
      ALTER TABLE event_bookings ADD COLUMN payment_ref TEXT;
      ALTER TABLE event_bookings ADD COLUMN payment_sent_at TIMESTAMPTZ;
      -- staff's words when a payment was not found, or why a booking was released
      ALTER TABLE event_bookings ADD COLUMN payment_note TEXT;
      -- lets the receipt photo follow the payment details, without the phone number in the address
      ALTER TABLE event_bookings ADD COLUMN receipt_token TEXT;
      -- one transaction pays for one booking only
      CREATE UNIQUE INDEX event_bookings_payment_ref ON event_bookings (payment_ref) WHERE payment_ref IS NOT NULL;

      -- the photo or PDF of the receipt a guest sent
      CREATE TABLE booking_receipts (
        booking_id  INTEGER     PRIMARY KEY REFERENCES event_bookings (id) ON DELETE CASCADE,
        mime        TEXT        NOT NULL,
        bytes       BYTEA       NOT NULL,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      -- settings staff change in the staff area; 'payment': the CBE account and the telebirr number
      CREATE TABLE settings (
        key         TEXT        PRIMARY KEY,
        value       JSONB       NOT NULL,
        updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `,
  },
];
