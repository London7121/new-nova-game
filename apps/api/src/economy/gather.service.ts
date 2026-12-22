import { Injectable } from '@nestjs/common';

import { ECONOMY_RULES, regenerateReserve } from '@afterworld/economy';
import { ErrorCode, type GatherJobView } from '@afterworld/shared';

import { ApiException } from '../common/api.exception.js';
import { isUniqueViolation } from '../database/prisma-errors.js';
import { PrismaService } from '../database/prisma.service.js';
import { HomeService } from './home.service.js';
import { lockPlayer } from './ledger.service.js';
import { SettlementService } from './settlement.service.js';

/**
 * Manual gathering (P7): a short server job at a deposit. The amount is taken
 * from the reserve when the job starts and credited when it is due.
 */
@Injectable()
export class GatherService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly home: HomeService,
    private readonly settlement: SettlementService,
  ) {}

  async start(userId: string, siteId: string, now = new Date()): Promise<GatherJobView> {
    await this.home.ensureHome(userId, now);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        await this.settlement.settle(tx, userId, now);

        const site = await tx.worldSite.findUnique({ where: { id: siteId } });
        if (
          !site ||
          site.siteType !== 'DEPOSIT' ||
          (site.ownerUserId && site.ownerUserId !== userId)
        ) {
          throw new ApiException(ErrorCode.NOT_FOUND, 'Deposit not found');
        }
        const running = await tx.productionJob.findFirst({
          where: { userId, jobType: 'GATHER', status: 'PENDING' },
          select: { id: true },
        });
        if (running) throw jobInProgress();

        const { gather } = ECONOMY_RULES;
        const regen = regenerateReserve(site.reserve, site.reserveUpdatedAt, now);
        const amount = Math.min(gather.amount, regen.reserve);
        if (amount <= 0) {
          throw new ApiException(ErrorCode.DEPOSIT_DEPLETED, 'The deposit is empty for now', {
            siteId,
          });
        }
        await tx.worldSite.update({
          where: { id: site.id },
          data: {
            reserve: regen.reserve - amount,
            reserveUpdatedAt: regen.updatedAt,
            version: { increment: 1 },
          },
        });
        const dueAt = new Date(now.getTime() + gather.seconds * 1000);
        const job = await tx.productionJob.create({
          data: {
            userId,
            siteId: site.id,
            jobType: 'GATHER',
            status: 'PENDING',
            startedAt: now,
            dueAt,
            inputSnapshot: { resource: site.resourceCode ?? gather.resource, amount },
          },
        });
        return {
          id: job.id,
          siteId: site.id,
          startedAt: now.toISOString(),
          dueAt: dueAt.toISOString(),
          amount,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw jobInProgress();
      throw error;
    }
  }
}

function jobInProgress(): ApiException {
  return new ApiException(ErrorCode.JOB_IN_PROGRESS, 'You are already gathering');
}
