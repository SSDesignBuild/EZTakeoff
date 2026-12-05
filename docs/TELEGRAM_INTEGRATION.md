# Telegram staff messaging

Telegram is the approved mobile channel for EZTakeoff owner approvals and
completion updates. The bridge is deliberately staff-only and is separate from
client review, public design payloads and the Estimator handoff.

## Runtime pieces

- `netlify/functions/telegram-webhook.mjs` accepts Telegram `message` updates,
  verifies `X-Telegram-Bot-Api-Secret-Token`, filters to the configured owner
  chat, and stores an idempotent inbound record through Supabase.
- `netlify/functions/telegram-send.mjs` sends an outbound message only when
  the internal bearer secret and the configured owner chat both match. It logs
  the sent message after Telegram accepts it.
- `scripts/register-telegram-webhook.mjs` registers the deployed webhook with
  Telegram. It never prints the bot token.
- `supabase/migrations/20261205103446_telegram_message_bridge.sql` keeps the
  message table in `ez_private`, enables RLS, removes direct table grants, and
  exposes only a staff-gated inbox plus service-role webhook RPCs.

## Secrets and setup

Set these as Netlify **runtime/function secrets**, never in `netlify.toml`, the
browser bundle, WhatsApp/Telegram messages or Git:

| Secret | Purpose |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | BotFather token used only by the functions and registration script |
| `TELEGRAM_WEBHOOK_SECRET` | Secret Telegram sends in the webhook header |
| `TELEGRAM_SEND_SECRET` | Bearer secret for the private outbound function |
| `TELEGRAM_ALLOWED_CHAT_ID` | Sergio's Telegram chat ID; rejects every other chat |
| `EZTAKEOFF_SUPABASE_URL` | Dedicated EZTakeoff Supabase URL |
| `EZTAKEOFF_SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service-role key |

Apply the migration only to the dedicated EZTakeoff database, then deploy the
exact Git candidate. After deployment, run the registration script with:

```powershell
$env:TELEGRAM_BOT_TOKEN = '<local secret value>'
$env:TELEGRAM_WEBHOOK_URL = 'https://eztakeoff.netlify.app/.netlify/functions/telegram-webhook'
$env:TELEGRAM_WEBHOOK_SECRET = '<local webhook secret>'
node scripts/register-telegram-webhook.mjs
```

The owner must first create the bot with BotFather and send it `/start` from
the mobile Telegram account. Before registering the webhook, retrieve the
numeric chat ID locally (the script never prints the bot token):

```powershell
$env:TELEGRAM_BOT_TOKEN = '<local secret value>'
node scripts/get-telegram-chat-id.mjs
```

Set the returned `chatId` as `TELEGRAM_ALLOWED_CHAT_ID`; do not guess it from
the phone number. Then apply the migration, deploy, and register the webhook.

## Safety and current boundary

Updates are not broadcast to clients. Inbound messages are retained only in
the private staff table and should be checked during an active EZTakeoff task.
This desktop agent still cannot remain awake after a response, so the webhook
stores replies reliably but does not wake a finished chat by itself. A later
task can read the staff inbox and continue from the owner's latest response.
