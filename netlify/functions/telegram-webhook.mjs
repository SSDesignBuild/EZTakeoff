const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8' },
});

function env(name) {
  const runtime = globalThis.Netlify?.env?.get?.(name);
  if (typeof runtime === 'string' && runtime) return runtime;
  return typeof process !== 'undefined' ? String(process.env?.[name] ?? '') : '';
}

export function parseTelegramUpdate(update) {
  const updateId = Number(update?.update_id);
  const message = update?.message ?? update?.edited_message;
  const chatId = message?.chat?.id;
  const text = message?.text;
  if (!Number.isSafeInteger(updateId) || updateId < 0 || chatId === undefined || chatId === null) return null;
  if (typeof text !== 'string' || text.length < 1 || text.length > 4096) return null;
  const from = message?.from ?? {};
  const senderName = [from.first_name, from.last_name].filter(Boolean).join(' ').trim() || from.username || null;
  return {
    updateId,
    messageId: Number.isSafeInteger(Number(message.message_id)) ? Number(message.message_id) : null,
    chatId: String(chatId),
    chatType: typeof message?.chat?.type === 'string' ? message.chat.type : null,
    senderId: from.id === undefined || from.id === null ? null : String(from.id),
    senderName,
    text,
    messageDate: Number.isSafeInteger(Number(message.date)) ? Number(message.date) : null,
  };
}

async function supabaseRpc(name, body) {
  const url = env('EZTAKEOFF_SUPABASE_URL') || env('VITE_EZTAKEOFF_SUPABASE_URL') || env('SUPABASE_URL');
  const key = env('EZTAKEOFF_SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Telegram bridge storage is not configured');
  const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Telegram bridge storage returned ${response.status}`);
  return response.json().catch(() => null);
}

export default async (request) => {
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);
  const webhookSecret = env('TELEGRAM_WEBHOOK_SECRET');
  if (!webhookSecret) return json({ ok: false, error: 'Telegram webhook is not configured' }, 503);
  if (request.headers.get('x-telegram-bot-api-secret-token') !== webhookSecret)
    return json({ ok: false, error: 'Unauthorized' }, 401);

  let update;
  try { update = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400); }
  const message = parseTelegramUpdate(update);
  if (!message) return json({ ok: true, ignored: true });
  const allowedChatId = env('TELEGRAM_ALLOWED_CHAT_ID').trim();
  if (allowedChatId && message.chatId !== allowedChatId) return json({ ok: false, error: 'Forbidden' }, 403);

  try {
    await supabaseRpc('ez_telegram_ingest', {
      p_update_id: message.updateId,
      p_chat_id: message.chatId,
      p_message_id: message.messageId,
      p_sender_id: message.senderId,
      p_sender_name: message.senderName,
      p_text: message.text,
      p_metadata: { chatType: message.chatType, messageDate: message.messageDate },
    });
    return json({ ok: true, stored: true });
  } catch {
    // A non-2xx response makes Telegram retry the update; do not expose storage details.
    return json({ ok: false, error: 'Message storage unavailable' }, 503);
  }
};
