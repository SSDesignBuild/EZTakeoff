const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

;(async () => {
const envValues = Object.create(null);
globalThis.Netlify = { env: { get: (name) => envValues[name] ?? '' } };
const fetchCalls = [];
globalThis.fetch = async (url, options = {}) => {
  fetchCalls.push({ url: String(url), options });
  return new Response(JSON.stringify({ ok: true, result: { message_id: 77 } }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
};

const root = path.resolve(__dirname, '..');
const importWithFreshCache = (relative, tag) => import(`${pathToFileURL(path.join(root, relative)).href}?test=${tag}`);
const webhook = await importWithFreshCache('netlify/functions/telegram-webhook.mjs', 'webhook');
const sender = await importWithFreshCache('netlify/functions/telegram-send.mjs', 'sender');

assert.deepEqual(webhook.parseTelegramUpdate({
  update_id: 42,
  message: {
    message_id: 7,
    date: 1733350000,
    text: 'approve preview',
    chat: { id: 12345, type: 'private' },
    from: { id: 99, first_name: 'Sergio', username: 'sergio' },
  },
}), {
  updateId: 42,
  messageId: 7,
  chatId: '12345',
  chatType: 'private',
  senderId: '99',
  senderName: 'Sergio',
  text: 'approve preview',
  messageDate: 1733350000,
});
assert.equal(webhook.parseTelegramUpdate({ update_id: 43, message: { chat: { id: 12345 } } }), null);

Object.assign(envValues, {
  TELEGRAM_WEBHOOK_SECRET: 'hook-secret',
  TELEGRAM_SEND_SECRET: 'send-secret',
  TELEGRAM_BOT_TOKEN: 'bot-token',
  TELEGRAM_ALLOWED_CHAT_ID: '12345',
  EZTAKEOFF_SUPABASE_URL: 'https://ez.example',
  EZTAKEOFF_SUPABASE_SERVICE_ROLE_KEY: 'service-key',
});

const update = {
  update_id: 42,
  message: {
    message_id: 7,
    date: 1733350000,
    text: 'approve preview',
    chat: { id: 12345, type: 'private' },
    from: { id: 99, first_name: 'Sergio' },
  },
};
let response = await webhook.default(new Request('https://example.test/.netlify/functions/telegram-webhook', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': 'hook-secret' },
  body: JSON.stringify(update),
}));
assert.equal(response.status, 200);
assert.equal(fetchCalls.at(-1).url, 'https://ez.example/rest/v1/rpc/ez_telegram_ingest');
assert.match(fetchCalls.at(-1).options.body, /"p_update_id":42/);
assert.match(fetchCalls.at(-1).options.body, /"p_chat_id":"12345"/);

response = await webhook.default(new Request('https://example.test/.netlify/functions/telegram-webhook', {
  method: 'POST',
  headers: { 'x-telegram-bot-api-secret-token': 'wrong' },
  body: JSON.stringify(update),
}));
assert.equal(response.status, 401);

response = await webhook.default(new Request('https://example.test/.netlify/functions/telegram-webhook', {
  method: 'POST',
  headers: { 'x-telegram-bot-api-secret-token': 'hook-secret' },
  body: JSON.stringify({ ...update, message: { ...update.message, chat: { id: 54321, type: 'private' } } }),
}));
assert.equal(response.status, 403);

fetchCalls.length = 0;
response = await sender.default(new Request('https://example.test/.netlify/functions/telegram-send', {
  method: 'POST',
  headers: { authorization: 'Bearer send-secret', 'content-type': 'application/json' },
  body: JSON.stringify({ text: 'Preview is ready' }),
}));
assert.equal(response.status, 200);
assert.match(fetchCalls[0].url, /^https:\/\/api\.telegram\.org\/bot/);
assert.match(fetchCalls[0].options.body, /"text":"Preview is ready"/);
assert.equal(fetchCalls[1].url, 'https://ez.example/rest/v1/rpc/ez_telegram_log_outbound');

response = await sender.default(new Request('https://example.test/.netlify/functions/telegram-send', {
  method: 'POST',
  headers: { authorization: 'Bearer wrong', 'content-type': 'application/json' },
  body: JSON.stringify({ text: 'blocked' }),
}));
assert.equal(response.status, 401);

console.log('PASS Telegram webhook authentication, owner-chat filtering, idempotent RPC wiring, and outbound sender');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
