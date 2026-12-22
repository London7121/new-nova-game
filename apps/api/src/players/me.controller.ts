import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  updateProfileRequestSchema,
  type MeResponse,
  type UpdateProfileRequest,
} from '@afterworld/shared';

import { CurrentAuth, type AuthContext } from '../auth/auth-context.js';
import { Idempotent } from '../common/idempotency/idempotency.interceptor.js';
import { PlayersService } from './players.service.js';

@ApiTags('player')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(private readonly players: PlayersService) {}

  @Get()
  @ApiOperation({ summary: 'The current player: account and profile' })
  me(@CurrentAuth() auth: AuthContext): Promise<MeResponse> {
    return this.players.getMe(auth.userId);
  }

  @Patch('profile')
  @Idempotent()
  @ApiOperation({ summary: 'Choose or change the display name, or change the language' })
  updateProfile(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: updateProfileRequestSchema }) body: UpdateProfileRequest,
  ): Promise<MeResponse> {
    return this.players.updateProfile(auth.userId, body);
  }
}
