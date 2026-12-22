import { Module } from '@nestjs/common';

import { PlayersModule } from '../players/players.module.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [PlayersModule],
  controllers: [AuthController],
  providers: [AuthService, SessionService, TokenService, AccessTokenGuard],
  exports: [SessionService, TokenService, AccessTokenGuard],
})
export class AuthModule {}
