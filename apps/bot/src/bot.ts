import { Bot, InlineKeyboard, type Context } from 'grammy';
import type { BotFullInfo } from 'grammy/types';

import { messagesFor } from './messages.js';

export interface BotOptions {
  token: string;
  webAppUrl: string;
  /** Pre-fetched bot info; lets tests run without calling Telegram's getMe. */
  botInfo?: BotFullInfo;
}

/**
 * Telegram bot shell: entry point, deep links, notifications and support only.
 * No game logic lives here (GDD §13); the bot delegates to the API.
 */
export function createBot({ token, webAppUrl, botInfo }: BotOptions): Bot {
  const bot = new Bot(token, botInfo ? { botInfo } : {});

  const openAppKeyboard = (ctx: Context) =>
    new InlineKeyboard().webApp(messagesFor(ctx.from?.language_code).openApp, webAppUrl);

  // Group chats are not supported; the bot only answers in private chats.
  const privateChats = bot.chatType('private');

  privateChats.command('start', async (ctx) => {
    await ctx.reply(messagesFor(ctx.from.language_code).welcome, {
      reply_markup: openAppKeyboard(ctx),
    });
  });

  privateChats.command('help', async (ctx) => {
    await ctx.reply(messagesFor(ctx.from.language_code).help);
  });

  bot.catch((err) => {
    console.error(`Bot update ${err.ctx.update.update_id} failed:`, err.error);
  });

  return bot;
}
