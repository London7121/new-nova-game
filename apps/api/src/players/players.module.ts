import { Module } from '@nestjs/common';

import { MeController } from './me.controller.js';
import { PlayersService } from './players.service.js';

@Module({
  controllers: [MeController],
  providers: [PlayersService],
  exports: [PlayersService],
})
export class PlayersModule {}
