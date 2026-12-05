CREATE TABLE IF NOT EXISTS sms_chat_jobs (
 inbox_id BIGINT NOT NULL PRIMARY KEY,
 attempts INT NOT NULL DEFAULT 0,
 available_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 reply VARCHAR(140),
 INDEX sms_chat_pending (reply, available_at, inbox_id),
 FOREIGN KEY (inbox_id) REFERENCES sms_inbox(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
