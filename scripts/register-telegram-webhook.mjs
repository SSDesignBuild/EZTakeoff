const required = (name) => {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
};

const token = required('TELEGRAM_BOT_TOKEN');
const webhookUrl = required('TELEGRAM_WEBHOOK_URL');
const secret = required('TELEGRAM_WEBHOOK_SECRET');
const response = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/setWebhook`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ url: webhookUrl, secret_token: secret, allowed_updates: ['message'], drop_pending_updates: false }),
});
const result = await response.json().catch(() => null);
if (!response.ok || result?.ok !== true) throw new Error('Telegram rejected the webhook registration');
console.log(JSON.stringify({ ok: true, description: result.description ?? null }));
