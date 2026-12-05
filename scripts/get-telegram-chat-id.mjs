const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) throw new Error('TELEGRAM_BOT_TOKEN is required');

const response = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?allowed_updates=%5B%22message%22%5D&limit=100`);
const payload = await response.json().catch(() => null);
if (!response.ok || payload?.ok !== true) throw new Error('Telegram did not return updates');

const chats = new Map();
for (const update of payload.result ?? []) {
  const message = update?.message ?? update?.edited_message;
  const chat = message?.chat;
  if (chat?.id === undefined || chat?.id === null) continue;
  chats.set(String(chat.id), {
    chatId: String(chat.id),
    type: chat.type ?? null,
    title: chat.title ?? null,
    username: chat.username ?? message?.from?.username ?? null,
    name: [chat.first_name, chat.last_name].filter(Boolean).join(' ').trim() || null,
  });
}

if (!chats.size) {
  console.log('No message updates found. Send /start to the bot from Telegram, then run this script again.');
} else {
  console.log(JSON.stringify([...chats.values()], null, 2));
}
