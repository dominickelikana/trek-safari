ALTER TABLE sms_outbox ADD COLUMN provider_message_id varchar(200);
CREATE INDEX sms_provider_id ON sms_outbox(provider_message_id) WHERE provider_message_id IS NOT NULL;

CREATE TABLE sms_inbox (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 provider_message_id varchar(200) NOT NULL UNIQUE,
 phone varchar(20) NOT NULL,
 destination varchar(64),
 message varchar(5000) NOT NULL,
 provider_date varchar(64),
 received_at timestamptz NOT NULL DEFAULT now()
);

-- Reports can arrive before the sending worker saves the provider message ID.
-- Keep them independently so correlation works regardless of arrival order.
CREATE TABLE sms_delivery_reports (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 provider_message_id varchar(200) NOT NULL,
 status varchar(64) NOT NULL,
 failure_reason varchar(160),
 received_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(provider_message_id, status)
);
