import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { Logger } from '@nestjs/common';

export class ResilientThrottlerStorage extends ThrottlerStorageRedisService {
  private readonly logger = new Logger(ResilientThrottlerStorage.name);

  async increment(
    ...args: Parameters<ThrottlerStorageRedisService['increment']>
  ) {
    try {
      return await super.increment(...args);
    } catch (error) {
      this.logger.warn(`Rate limit unavailable: ${String(error)}`);
      return {
        totalHits: 0,
        timeToExpire: 0,
        isBlocked: false,
        timeToBlockExpire: 0,
      };
    }
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }
}
