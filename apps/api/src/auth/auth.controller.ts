import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  refreshRequestSchema,
  telegramAuthRequestSchema,
  type AuthResponse,
  type RefreshRequest,
  type TelegramAuthRequest,
} from '@afterworld/shared';

import { RateLimit } from '../common/rate-limit/rate-limit.guard.js';
import { CurrentAuth, Public, type AuthContext } from './auth-context.js';
import { AuthService } from './auth.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('telegram')
  @Public()
  @HttpCode(200)
  @RateLimit({ name: 'auth', limit: 30, windowSeconds: 60 })
  @ApiOperation({ summary: 'Exchange Telegram Mini App init data for a session' })
  login(
    @Body({ schema: telegramAuthRequestSchema }) body: TelegramAuthRequest,
  ): Promise<AuthResponse> {
    return this.auth.loginWithTelegram(body.initData);
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @RateLimit({ name: 'auth', limit: 30, windowSeconds: 60 })
  @ApiOperation({ summary: 'Rotate the refresh token; reuse of an old token ends the session' })
  refresh(@Body({ schema: refreshRequestSchema }) body: RefreshRequest): Promise<AuthResponse> {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(200)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke the current session' })
  async logout(@CurrentAuth() auth: AuthContext): Promise<{ loggedOut: true }> {
    await this.auth.logout(auth.sessionId);
    return { loggedOut: true };
  }
}
