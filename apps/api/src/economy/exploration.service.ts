import { Injectable } from '@nestjs/common';

import { ECONOMY_RULES } from '@afterworld/economy';
import type { DiscoverResponse, RegionCoords, ResourceAmounts } from '@afterworld/shared';

import { WorldService } from '../world/world.service.js';
import { HomeService } from './home.service.js';
import { LedgerService, lockPlayer } from './ledger.service.js';
import { SettlementService } from './settlement.service.js';

/**
 * Region discovery with its economy (P8): the first discoverer pays the cost
 * and earns XP inside the discovery transaction. Rediscovering is free.
 */
@Injectable()
export class ExplorationService {
  constructor(
    private readonly world: WorldService,
    private readonly home: HomeService,
    private readonly ledger: LedgerService,
    private readonly settlement: SettlementService,
  ) {}

  async discover(
    userId: string,
    coords: RegionCoords,
    now = new Date(),
  ): Promise<DiscoverResponse> {
    await this.home.ensureHome(userId, now);
    const { cost, xp } = ECONOMY_RULES.discovery;
    const world = await this.world.getWorld();
    return this.world.discover(userId, coords, now, async (tx) => {
      await lockPlayer(tx, userId);
      await this.settlement.settle(tx, userId, now);
      const negative = Object.fromEntries(
        Object.entries(cost).map(([c, n]) => [c, -n]),
      ) as ResourceAmounts;
      await this.ledger.apply(tx, userId, negative, {
        reason: 'DISCOVERY_COST',
        referenceType: 'REGION',
        key: `DISCOVERY:${world.id}:${coords.x},${coords.y}`,
      });
      await this.settlement.awardXp(tx, userId, xp);
    });
  }
}
