# Trek Safari USSD + Africa's Talking sandbox SMS

Backend only: Express, MySQL and Africa's Talking SMS over HTTPS. The workspace was empty; there were no existing models or frontend to integrate. English and Kiswahili menus support tours, places, products, AFCON information and caller-specific order and booking history, including each request's type, status, listing and quantity.

## Start locally

Use Node.js 22+ and MySQL 8.4+ with InnoDB and utf8mb4.

```sh
npm install
cp .env.example .env
```

Create a database and set `DATABASE_URL` in `.env`. Use your own database credentials. Then:

```sh
npm run migrate
npm run dev
# For a normal server without file watching: npm start
```

The migration runner applies each numbered SQL migration once and verifies its checksum. Migration `001_initial.sql` creates the base schema (including outgoing provider IDs); `002_sms_callbacks.sql` adds incoming messages and delivery history. MySQL DDL commits implicitly: migrations use rerunnable table creation statements and a connection-scoped lock, rather than claiming transactional DDL. Add new migrations instead of editing applied files. No real catalog or AFCON data is seeded.

## Hardcoded sandbox data

Run this once to populate all menus with fixed examples:

```sh
npm run seed:demo
```

The hardcoded data is in `src/demo-data.js`: 5 fan tours, 7 places/services, 6 products, AFCON placeholder messages, and fixed English/Kiswahili SMS text. Listings have a `Demo` name and `DEMO-` code. The sample host-led dates, prices, stock and capacity are fictional test values. No real fixtures or confirmed stadiums are supplied. MySQL still stores sessions, requests and queued SMS; the seed provides ready-made catalog records.

The seed can be run again without duplicating records or replacing existing listings/AFCON content. A new session can use tour code `DEMO-FOOD1`. In English, choose Fan Tours → Enter tour code → `DEMO-FOOD1` → `2. Details by SMS`. Confirming a request queues a fixed demo confirmation with its actual reference. Products and demo places also offer `2. Details by SMS`. Demo service enquiries work without a real business contact.

Run `npm run worker` to deliver queued messages through your configured Africa's Talking sandbox. Visitor SMS goes to the caller number from the callback. No fictional phone numbers are hardcoded. Optionally set `DEMO_CONTACT_PHONE` to your own registered simulator number **before the first seed** to test owner/seller notifications too; otherwise those notifications are skipped. The seed does not change contacts on records already inserted. Synthetic test callbacks should not use your live outbox: automated tests use an isolated database and never send SMS.

### Demo payments in USSD

On a priced demo listing, start the request or enquiry and enter a quantity if prompted. On the confirmation screen choose **2. Payment**, then **1. Confirm payment**. The app records the displayed total in `demo_payments` and shows the request reference. It leaves the request pending for staff review, and no money is charged. Free and unpriced listings use the regular confirmation flow.

## Local MySQL configured in this workspace

MySQL 8.4 runs in the `pamoja-mysql` container at `127.0.0.1:3307`, database `pamoja`. The database persists in the `pamoja-mysql-data` volume. Generated credentials live in ignored `.local/mysql.env`; the application connection is in ignored `.env`. Your Africa's Talking settings are preserved.

After restarting the computer:

```sh
docker start pamoja-mysql
npm run dev
```

Stop the app with Ctrl+C and the database with `docker stop pamoja-mysql`. Use `npm run worker` separately for queued SMS.

On another machine, create a MySQL database and user, grant that user privileges on the application database, and configure:

```env
DATABASE_URL=mysql://pamoja:YOUR_URL_ENCODED_PASSWORD@127.0.0.1:3306/pamoja
```

The local MySQL connection uses its trusted RSA public key, copied to `.local/mysql-public-key.pem`. The URL includes `?serverPublicKeyPath=.local/mysql-public-key.pem`. For a hosted database, use `?ssl=true` to enable TLS with certificate verification. Credentials and public-key paths are configured per environment; credentials are never committed.

The previous local database is untouched, and its data was backed up in ignored `.local/pre-mysql-data.json` before switching. It contained only test sessions, with no catalog, requests or SMS jobs. Old sessions should redial; they are not restored into MySQL. For an existing populated deployment, import data with its original IDs and UTC dates before switching traffic; this repository does not automatically migrate production data between engines.

## Connect Africa's Talking sandbox

1. Open your [sandbox application](https://account.africastalking.com/apps/sandbox). Generate a sandbox API key and put it in `.env` as `AT_API_KEY`. Keep `AT_USERNAME=sandbox` and `AT_SMS_URL=https://api.sandbox.africastalking.com/version1/messaging`. Keep the key private.
2. Create a USSD channel under the sandbox USSD menu. Copy its complete service code into `USSD_SERVICE_CODE` in `.env`.
3. Set `USSD_CALLBACK_TOKEN` to a long random value. Run the app and expose port 3000 using `ngrok http 3000` (install/sign in to ngrok separately).
4. Set the channel callback URL to `https://<your-tunnel-host>/ussd?token=<your-token>`. Restart after environment changes. Update the callback whenever the tunnel hostname changes. The URL is configured in the dashboard, not in source code. Use URL-safe characters for the token and redact URL query strings from proxy/access logs.
5. Launch the simulator from the sandbox dashboard, register the test phone number there, and dial the channel's full service code. Sandbox interactions happen in the simulator, not on a real handset.
6. Configure SMS callbacks as described below. For SMS, start `npm run worker` in a separate terminal. Review the simulator's SMS inbox for the same test number. Leave `AT_SENDER_ID` empty unless you configured an approved sandbox sender.

You can also test only the SMS connection (this sends a message):

```sh
npm run sms -- "+255712345678" "Trek Safari sandbox test"
```

Use the phone registered in your simulator. A successful command means the provider accepted the SMS, not that a handset received it. `sendSms` in `src/sms.js` is reusable by future backend routes. It validates the provider response and times out after 3 seconds. No unauthenticated public SMS sending route is exposed.

Official setup references: [sandbox and simulator](https://help.africastalking.com/en/articles/1170660-how-do-i-get-started-on-the-africa-s-talking-sandbox), [USSD callback format](https://africastalkingltd.gitbooks.io/mobile-communication-apis/content/python/programmer_level/ussd.html), [SMS API](https://developers.africastalking.com/docs/sms/overview), [official SDK reference](https://github.com/AfricasTalkingLtd/africastalking-node.js/).

## SMS callbacks (based on your reference)

The Trek Safari menus and queued SMS sending remain in place. The integration follows your Express reference with form/JSON callback handling and separate outgoing SMS transport. This project uses ES modules, Node's built-in `.env` loading and the HTTPS SMS API directly; the CommonJS/`dotenv`/SDK snippets do not need to be copied into it.

After `npm run migrate`, configure these URLs in your sandbox SMS callback settings:

- Incoming messages: `https://<your-tunnel-host>/sms-incoming?token=<your-token>`
- Delivery reports: `https://<your-tunnel-host>/sms-delivery?token=<your-token>`

Set `SMS_CALLBACK_TOKEN` in `.env` to use a separate secret; otherwise these endpoints use `USSD_CALLBACK_TOKEN`. With neither token configured they reject requests. Restart the app after changes. For incoming SMS tests, create a two-way SMS shortcode in the sandbox and send to that shortcode from the simulator. A sender name alone does not provide a reply inbox. See the [official SMS callback walkthrough](https://blog.africastalking.com/how-to-send-data-and-receive-reports-using-africas-talking-apis-512720fe4d80).

Incoming fields: `id`, `from`, `text`; optional `to`, `date`. Delivery fields: `id`, `status`; optional `failureReason`. Both endpoints accept form-encoded or JSON payloads and return HTTP 200 `OK` only after persistence succeeds. Database failures return 503 so the provider can retry. Repeated incoming IDs and delivery ID/status pairs are deduplicated. Incoming messages are stored. With Gemini configured, messages that start with `AI ` also queue an AI reply.

The worker records the outgoing provider `messageId` in `sms_outbox.provider_message_id`. Join that field to `sms_delivery_reports.provider_message_id` to inspect delivery history. Reports are stored independently, including unmatched reports, so they can arrive before the send response is committed. They do not modify tour/order status. `sent_at` means the provider accepted the message; it does not prove delivery. Direct `npm run sms` tests bypass the outbox, so their delivery reports remain unlinked. Apply retention to `sms_inbox` and `sms_delivery_reports` as well as the outbox.

### Gemini chat over SMS

Add `GEMINI_API_KEY` to `.env` using an API key from [Google AI Studio](https://aistudio.google.com/api-keys). The optional `GEMINI_MODEL` defaults to `gemini-3.8-flash`. Run `npm run migrate`, restart the web server, and start or restart `npm run worker`.

In the Africa’s Talking sandbox simulator, send `AI What should I pack for a safari?` to your two-way shortcode. Check the same simulator number’s inbox, then send `AI What about during the rainy season?` to test follow-up context. Each chat text needs the `AI ` prefix. Replies use the existing SMS sender settings.

Gemini receives the question and up to three recent exchanges for the same phone and destination from the prior day. The request does not include phone numbers or webhook credentials as separate fields. Failed Gemini requests retry up to three attempts. Check `sms_chat_jobs` for generation and `sms_outbox` for provider submission.

Example callback test (use a synthetic ID):

```sh
curl -X POST 'http://localhost:3000/sms-incoming?token=<your-token>' \
  --data-urlencode 'id=ATXid_local_test' \
  --data-urlencode 'from=+255712345678' \
  --data-urlencode 'text=Hello Trek Safari'
```

## Callback contract

Route: `POST /ussd`. Accepts form-encoded data or JSON with string fields `sessionId`, `serviceCode`, `phoneNumber`, `text`. Responses are `text/plain` and begin with `CON` or `END`.

```sh
curl -X POST 'http://localhost:3000/ussd?token=<your-token>' \
  --data-urlencode 'sessionId=sandbox-test-1' \
  --data-urlencode 'serviceCode=<your-service-code>' \
  --data-urlencode 'phoneNumber=+255712345678' \
  --data-urlencode 'text='
```

Sample first response:

```text
CON Trek Safari
1. English
2. Kiswahili
```

Repeat with the same session, phone and code and `text=1` for English. Subsequent calls contain accumulated input, for example `1*1`, `1*1*1`. Every callback appends exactly one answer. Initialize each new session with empty `text`; arbitrary mid-session bootstrapping is rejected. Invalid menu choices redisplay the current menu; they remain part of accumulated input. `0` returns to the previous screen, `9` pages forward and `8` pages backward where displayed. A final confirmation resembles:

```text
END Request PF-123456ABCDEF: pending. Await confirmation; no payment taken.
```

MySQL stores language, selected IDs, navigation and cached responses. Retried callbacks return the same response without creating another request or SMS job. Sessions bind to the normalized phone and service code, expire after 15 minutes, and accept at most 80 input components/2048 characters. Restarting the server retains live sessions. Expired sessions must redial with a new session ID. Requests are never looked up by a caller-supplied phone menu input.

## Populate the catalog

Authorized staff currently maintain data through trusted database access; publishing/admin web routes are outside this backend task. Listings start inactive. Publish by setting `active=true` only when the content and contact details are reviewed.

`listings.kind` is `tour`, `place` or `product`. Category values:

- Tours: `food`, `culture`. Tours require `tour_type=self_guided` or `host_led`. Optional `code` enables direct lookup. Add `starts_at` (timestamp with zone), `capacity`, `duration_minutes`, `price_minor`, `currency`, and `owner_phone` when known. Dates display in East Africa Time. Self-guided tours request interest/access; host-led listings request participation. Remaining capacity counts accepted requests only. Pending requests do not reserve capacity.
- Places: `food`, `accommodation`, `transport`, `attractions`, `operators`. Set `contact_phone` to a valid international phone to offer contact/SMS enquiries.
- Products: `jerseys`, `souvenirs`, `crafts`, `food`. Include `seller`, `stock`, `price_minor`, `currency`, `owner_phone`. Null stock means availability is confirmed by enquiry. Quantities are 1–999. Monetary values use hundredths of the currency unit (`10000` = `100.00 TZS`). Requests capture the quoted unit price. Price or date changes require redialling and reviewing again.

Use concise names/descriptions and consistent location spelling. Lists have two items per page; selecting a listing shows available details. Phone normalization accepts Tanzanian local format and international numbers. AFCON content comes only from unexpired `information` records with source URL, review time and expiry, maintained by authorized staff. Otherwise the menu directs callers to official sources. Nearby food/transport uses the place catalog and a location picker.

Requests have `pending`, `accepted`, `declined`, `fulfilled` statuses. Staff must verify capacity/stock and contact the visitor before acceptance. Status updates and stock/capacity management require a future authenticated admin integration or trusted database operations; no automatic acceptance, charge or payment occurs. Set `updated_at=now()` when editing records. Active tour requests are unique per phone/tour through a generated nullable column and unique index. Idempotency keys are stored as SHA-256 hashes to keep indexes bounded. Product and service requests deduplicate callback retries; a new session can submit a new enquiry.

## SMS delivery and operations

Request creation and SMS jobs commit together. Only then can `npm run worker` send visitor confirmations and owner/seller notifications. Invalid/missing recipient contacts are skipped. A request remains saved if SMS delivery fails. The worker retries failures up to five times with exponential delays; inspect unsent rows with `attempts>=5` to resolve configuration and retry deliberately. Detail-by-SMS actions enqueue a separate message. SMS jobs are deduplicated, but delivery is **at least once**: a worker crash after provider acceptance and before database commit can result in a repeated SMS.

Database queries have timeouts and bounded page sizes. Database outages return a helpful `END` without SQL/internal details. Run the app and worker as supervised services. Protect the callback through HTTPS and the configured token; do not expose the database. In production `USSD_SERVICE_CODE` and `USSD_CALLBACK_TOKEN` are mandatory. The provider does not supply a verified caller identity to an otherwise public application endpoint; callback protection is required before trusting the phone field. Apply ingress rate limits and provider IP restrictions supported by your hosting setup.

Delete expired `ussd_sessions` periodically using `expires_at`, and apply your retention policy to requests and sent SMS jobs. Avoid logging callback bodies, phone numbers, keys or tokens. For hosted MySQL, enable TLS with `?ssl=true` and follow your provider's certificate instructions.

Environment variables: `DATABASE_URL` (required), `PORT` (3000), `USSD_SERVICE_CODE`, `USSD_CALLBACK_TOKEN`, `SMS_CALLBACK_TOKEN` (optional separate SMS webhook token), `NODE_ENV`, `SESSION_TTL_MINUTES` (1–60, default 15), `AT_USERNAME`, `AT_API_KEY`, `AT_SMS_URL`, `AT_SENDER_ID` (optional), `DEMO_CONTACT_PHONE` (optional simulator recipient for seeded business contacts). See `.env.example`.

## Verification and file map

```sh
npm run check
npm test
TEST_DATABASE_URL='mysql://<test-user>:<password>@localhost/mysql?ssl=true' npm test
```

The integration test creates and removes its own isolated database; use a dedicated MySQL test server and a test account permitted to create/drop databases. Test data and outgoing jobs stay in that isolated database; no SMS is sent. Without `TEST_DATABASE_URL`, that test is skipped. Tests cover phone/input validation, navigation/language, HTTP error formats, SMS provider failures, persistence, duplicate retries, privacy, stock/capacity, quote changes, transaction rollback, SMS callback persistence/deduplication and delivery correlation.

- `src/app.js`, `src/callback.js`, `src/server.js`: HTTP, callback validation and durable session handling.
- `src/menu.js`, `src/i18n.js`: navigation and translations.
- `src/demo-data.js`, `scripts/seed-demo.js`: hardcoded sandbox listings, messages and idempotent seeding.
- `src/services.js`, `src/phone.js`, `src/db.js`: reusable discovery/request services, normalization and persistence.
- `src/sms.js`, `src/worker.js`, `src/sms-callbacks.js`, `scripts/send-sms.js`: SMS transport, retry queue, incoming/delivery callbacks and standalone connection test.
- `migrations/001_initial.sql`, `migrations/002_sms_callbacks.sql`, `scripts/migrate.js`: database setup and SMS callback migration.
- `test/`: unit, HTTP and real MySQL integration tests.

Remaining external setup: database credentials, sandbox key, USSD channel/service code, public callback URL and simulator test phone. Actual Africa's Talking delivery cannot be verified without that account setup. No frontend was built.
