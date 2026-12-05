CREATE TABLE listings (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kind text NOT NULL CHECK (kind IN ('tour','place','product')),
 category text NOT NULL,
 code text UNIQUE,
 name varchar(100) NOT NULL,
 description varchar(300) NOT NULL DEFAULT '',
 location varchar(80) NOT NULL,
 active boolean NOT NULL DEFAULT false,
 tour_type text CHECK (tour_type IN ('self_guided','host_led')),
 starts_at timestamptz,
 capacity integer CHECK (capacity >= 0),
 duration_minutes integer CHECK (duration_minutes > 0),
 price_minor bigint CHECK (price_minor BETWEEN 0 AND 1000000000000),
 currency varchar(3) NOT NULL DEFAULT 'TZS',
 seller varchar(100),
 stock integer CHECK (stock >= 0),
 contact_phone varchar(20),
 owner_phone varchar(20),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (kind <> 'tour' OR tour_type IS NOT NULL)
);
CREATE INDEX listings_discovery ON listings(kind, category, location, id) WHERE active;
CREATE TABLE requests (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 reference varchar(24) NOT NULL UNIQUE,
 request_type text NOT NULL CHECK (request_type IN ('tour','place','product')),
 phone varchar(20) NOT NULL,
 listing_id bigint NOT NULL REFERENCES listings(id),
 quantity integer NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 999),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','fulfilled')),
 language text NOT NULL CHECK (language IN ('en','sw')),
 unit_price_minor bigint,
 currency varchar(3) NOT NULL,
 idempotency_key text NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_active_tour_request ON requests(phone, listing_id) WHERE request_type='tour' AND status IN ('pending','accepted');
CREATE INDEX caller_requests ON requests(phone, id DESC);
CREATE TABLE ussd_sessions (
 session_id varchar(128) PRIMARY KEY,
 phone varchar(20) NOT NULL,
 service_code varchar(64) NOT NULL,
 state jsonb NOT NULL DEFAULT '{"screen":"language","lang":"en"}',
 last_text text,
 responses jsonb NOT NULL DEFAULT '{}',
 expires_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_expiry ON ussd_sessions(expires_at);
CREATE TABLE sms_outbox (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 dedupe_key text UNIQUE NOT NULL,
 phone varchar(20) NOT NULL,
 message text NOT NULL,
 attempts integer NOT NULL DEFAULT 0,
 available_at timestamptz NOT NULL DEFAULT now(),
 sent_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sms_pending ON sms_outbox(available_at, id) WHERE sent_at IS NULL AND attempts < 5;
-- Only publish AFCON entries reviewed by an authorized editor; no fixtures are seeded.
CREATE TABLE information (
 topic text PRIMARY KEY CHECK (topic IN ('matches','stadiums','travel')),
 content varchar(900) NOT NULL,
 source_url text NOT NULL,
 verified_at timestamptz NOT NULL,
 valid_until timestamptz NOT NULL
);
