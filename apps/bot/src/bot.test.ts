import type { Update, BotFullInfo } from 'grammy/types';
import { beforeEach, describe, expect, it } from 'vitest';

import { createBot } from './bot.js';
import { messages } from './messages.js';

const botInfo: BotFullInfo = {
  id: 1,
  is_bot: true,
  first_name: 'NOVA',
  username: 'nova_test_bot',
  can_join_groups: false,
  can_read_all_group_messages: false,
  can_manage_bots: false,
  supports_guest_queries: false,
  supports_inline_queries: false,
  needs_inline_query_location: false,
  supports_join_request_queries: false,
  has_topic_sidebar: false,
  can_connect_to_business: false,
  has_main_web_app: false,
  has_topics_enabled: false,
  allows_users_to_create_topics: false,
};

interface SentCall {
  method: string;
  payload: Record<string, unknown>;
}

function setup() {
  const bot = createBot({
    token: '1:test-token-test-token-test-token-xx',
    webAppUrl: 'https://nova.example.com',
    botInfo,
  });
  const calls: SentCall[] = [];
  // Intercept outgoing Bot API calls instead of hitting Telegram.
  bot.api.config.use((_prev, method, payload) => {
    calls.push({ method, payload });
    return Promise.resolve({ ok: true, result: true } as never);
  });
  return { bot, calls };
}

function command(
  text: string,
  languageCode?: string,
  chatType: 'private' | 'group' = 'private',
): Update {
  const from = {
    id: 42,
    is_bot: false,
    first_name: 'Ali',
    ...(languageCode ? { language_code: languageCode } : {}),
  };
  const chat =
    chatType === 'private'
      ? { id: 42, type: 'private' as const, first_name: 'Ali' }
      : { id: -100, type: 'group' as const, title: 'Group' };
  return {
    update_id: 1,
    message: {
      message_id: 1,
      date: 0,
      chat,
      from,
      text,
      entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0]!.length }],
    },
  };
}

describe('bot', () => {
  let ctx: ReturnType<typeof setup>;
  beforeEach(() => {
    ctx = setup();
  });

  it('answers /start with an Uzbek welcome and a Mini App button by default', async () => {
    await ctx.bot.handleUpdate(command('/start'));

    expect(ctx.calls).toHaveLength(1);
    const [call] = ctx.calls;
    expect(call?.method).toBe('sendMessage');
    expect(call?.payload['text']).toBe(messages.uz.welcome);
    expect(call?.payload['reply_markup']).toEqual({
      inline_keyboard: [
        [{ text: messages.uz.openApp, web_app: { url: 'https://nova.example.com' } }],
      ],
    });
  });

  it('answers in English for English-language clients', async () => {
    await ctx.bot.handleUpdate(command('/start', 'en-US'));
    expect(ctx.calls[0]?.payload['text']).toBe(messages.en.welcome);
  });

  it('answers /help', async () => {
    await ctx.bot.handleUpdate(command('/help', 'uz'));
    expect(ctx.calls[0]?.payload['text']).toBe(messages.uz.help);
  });

  it('ignores commands in group chats', async () => {
    await ctx.bot.handleUpdate(command('/start', 'uz', 'group'));
    expect(ctx.calls).toHaveLength(0);
  });
});
