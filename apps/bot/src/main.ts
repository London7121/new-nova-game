import { createServer } from 'node:http';

import { webhookCallback } from 'grammy';

import { createBot } from './bot.js';
import { loadBotEnv } from './env.js';

let env;
try {
  env = loadBotEnv();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const bot = createBot({ token: env.TELEGRAM_BOT_TOKEN, webAppUrl: env.WEB_APP_URL });

// The chat menu button opens the Mini App directly, next to the message field.
await bot.api.setChatMenuButton({
  menu_button: { type: 'web_app', text: 'NOVA', web_app: { url: env.WEB_APP_URL } },
});

await bot.api.setMyCommands([
  { command: 'start', description: 'NOVA’ni ochish / Open NOVA' },
  { command: 'help', description: 'Yordam / Help' },
]);

if (env.TELEGRAM_WEBHOOK_URL && env.TELEGRAM_WEBHOOK_SECRET) {
  // Production: Telegram pushes updates; the secret token header is verified by grammY.
  const handle = webhookCallback(bot, 'http', { secretToken: env.TELEGRAM_WEBHOOK_SECRET });
  const server = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'content-type': 'application/json' }).end('{"status":"ok"}');
      return;
    }
    if (req.method === 'POST' && req.url === '/telegram/webhook') {
      void handle(req, res);
      return;
    }
    res.writeHead(404).end();
  });
  await bot.api.setWebhook(env.TELEGRAM_WEBHOOK_URL, {
    secret_token: env.TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ['message', 'callback_query'],
  });
  server.listen(env.BOT_PORT, () => console.log(`Bot webhook listening on :${env.BOT_PORT}`));
  const shutdown = () => server.close(() => process.exit(0));
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} else {
  // Development: long polling. Removes any webhook so polling can receive updates.
  await bot.api.deleteWebhook();
  process.once('SIGINT', () => void bot.stop());
  process.once('SIGTERM', () => void bot.stop());
  await bot.start({
    drop_pending_updates: true,
    allowed_updates: ['message', 'callback_query'],
    onStart: (info) => console.log(`Bot @${info.username} started (long polling)`),
  });
}
