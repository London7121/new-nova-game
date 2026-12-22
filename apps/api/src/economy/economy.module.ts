import { Module } from '@nestjs/common';

import { HistoryModule } from '../history/history.module.js';
import { WorldModule } from '../world/world.module.js';
import { BuildingsController } from './buildings.controller.js';
import { BuildingsService } from './buildings.service.js';
import { EconomyController } from './economy.controller.js';
import { ExplorationController } from './exploration.controller.js';
import { ExplorationService } from './exploration.service.js';
import { GatherService } from './gather.service.js';
import { HomeService } from './home.service.js';
import { LedgerService } from './ledger.service.js';
import { SettlementService } from './settlement.service.js';

@Module({
  imports: [WorldModule, HistoryModule],
  controllers: [EconomyController, BuildingsController, ExplorationController],
  providers: [
    LedgerService,
    SettlementService,
    HomeService,
    GatherService,
    BuildingsService,
    ExplorationService,
  ],
})
export class EconomyModule {}
