CREATE TABLE IF NOT EXISTS listings (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 kind VARCHAR(16) NOT NULL CHECK (kind IN ('tour','place','product')),
 category VARCHAR(32) NOT NULL,
 code VARCHAR(32) UNIQUE,
 name VARCHAR(100) NOT NULL,
 description VARCHAR(300) NOT NULL DEFAULT '',
 location VARCHAR(80) NOT NULL,
 active BOOLEAN NOT NULL DEFAULT FALSE,
 tour_type VARCHAR(16) CHECK (tour_type IN ('self_guided','host_led')),
 starts_at DATETIME(3),
 capacity INT CHECK (capacity >= 0),
 duration_minutes INT CHECK (duration_minutes > 0),
 price_minor BIGINT CHECK (price_minor BETWEEN 0 AND 1000000000000),
 currency VARCHAR(3) NOT NULL DEFAULT 'TZS',
 seller VARCHAR(100),
 stock INT CHECK (stock >= 0),
 contact_phone VARCHAR(20),
 owner_phone VARCHAR(20),
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 CHECK (kind <> 'tour' OR tour_type IS NOT NULL),
 INDEX listings_discovery (active, kind, category, location, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS requests (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 reference VARCHAR(24) NOT NULL UNIQUE,
 request_type VARCHAR(16) NOT NULL CHECK (request_type IN ('tour','place','product')),
 phone VARCHAR(20) NOT NULL,
 listing_id BIGINT NOT NULL,
 quantity INT NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 1 AND 999),
 status VARCHAR(16) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','declined','fulfilled')),
 language VARCHAR(2) NOT NULL CHECK (language IN ('en','sw')),
 unit_price_minor BIGINT,
 currency VARCHAR(3) NOT NULL,
 idempotency_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 active_tour_listing_id BIGINT GENERATED ALWAYS AS
   (CASE WHEN request_type='tour' AND status IN ('pending','accepted') THEN listing_id ELSE NULL END) STORED,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 FOREIGN KEY (listing_id) REFERENCES listings(id),
 UNIQUE KEY one_active_tour_request (phone, active_tour_listing_id),
 INDEX caller_requests (phone, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS ussd_sessions (
 session_id VARCHAR(128) NOT NULL PRIMARY KEY,
 phone VARCHAR(20) NOT NULL,
 service_code VARCHAR(64) NOT NULL,
 state JSON NOT NULL,
 last_text TEXT,
 responses JSON NOT NULL,
 expires_at DATETIME(3) NOT NULL,
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX session_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS sms_outbox (
 id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
 dedupe_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 phone VARCHAR(20) NOT NULL,
 message TEXT NOT NULL,
 attempts INT NOT NULL DEFAULT 0,
 available_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 sent_at DATETIME(3),
 provider_message_id VARCHAR(200),
 created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 INDEX sms_pending (sent_at, available_at, id),
 INDEX sms_provider_id (provider_message_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS information (
 topic VARCHAR(16) NOT NULL PRIMARY KEY CHECK (topic IN ('matches','stadiums','travel')),
 content VARCHAR(900) NOT NULL,
 source_url TEXT NOT NULL,
 verified_at DATETIME(3) NOT NULL,
 valid_until DATETIME(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
