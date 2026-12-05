const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8' },
});

function env(name) {
  const runtime = globalThis.Netlify?.env?.get?.(name);
  if (typeof runtime === 'string' && runtime) return runtime;
  return typeof process !== 'undefined' ? String(process.env?.[name] ?? '') : '';
}

async function supabaseRpc(name, body) {
  const url = env('EZTAKEOFF_SUPABASE_URL') || env('VITE_EZTAKEOFF_SUPABASE_URL') || env('SUPABASE_URL');
  const key = env('EZTAKEOFF_SUPABASE_SERVICE_ROLE_KEY') || env('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return false;
  const response = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  return response.ok;
}

export default async (request) => {
  if (request.method !== 'POST') return json({ ok: false, error: 'Method not allowed' }, 405);
  const sendSecret = env('TELEGRAM_SEND_SECRET');
  if (!sendSecret) return json({ ok: false, error: 'Telegram sender is not configured' }, 503);
  if (request.headers.get('authorization') !== `Bearer ${sendSecret}`)
    return json({ ok: false, error: 'Unauthorized' }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid JSON' }, 400); }
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  const configuredChatId = env('TELEGRAM_ALLOWED_CHAT_ID').trim();
  const chatId = body?.chat_id === undefined ? configuredChatId : String(body.chat_id);
  if (!chatId || (configuredChatId && chatId !== configuredChatId) || text.length < 1 || text.length > 4096)
    return json({ ok: false, error: 'Invalid message' }, 400);

  const token = env('TELEGRAM_BOT_TOKEN');
  if (!token) return json({ ok: false, error: 'Telegram bot is not configured' }, 503);
  let telegram;
  try {
    const response = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    telegram = await response.json().catch(() => null);
    if (!response.ok || telegram?.ok !== true) return json({ ok: false, error: 'Telegram rejected the message' }, 502);
  } catch {
    return json({ ok: false, error: 'Telegram unavailable' }, 502);
  }

  const messageId = telegram?.result?.message_id;
  const logged = await supabaseRpc('ez_telegram_log_outbound', {
    p_chat_id: chatId,
    p_message_id: Number.isSafeInteger(Number(messageId)) ? Number(messageId) : null,
    p_text: text,
    p_metadata: { source: 'eztakeoff-telegram-send' },
  }).catch(() => false);
  return json({ ok: true, sent: true, logged });
};
