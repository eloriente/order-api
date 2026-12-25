import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly redis: Redis;
  private readonly ttl: number;

  constructor(config: ConfigService) {
    this.ttl = config.getOrThrow<number>('CACHE_TTL_SECONDS');
    this.redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      commandTimeout: 500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
    this.redis.on('error', (error) => this.logger.warn(error.message));
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redis.get(key);
      return value ? (JSON.parse(value) as T) : null;
    } catch (error) {
      this.logger.warn(`Cache read failed: ${String(error)}`);
      return null;
    }
  }

  async set(key: string, value: unknown): Promise<void> {
    try {
      await this.redis.set(key, JSON.stringify(value), 'EX', this.ttl);
    } catch (error) {
      this.logger.warn(`Cache write failed: ${String(error)}`);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.redis.del(key);
    } catch (error) {
      this.logger.warn(`Cache write failed: ${String(error)}`);
    }
  }

  async incr(key: string): Promise<void> {
    try {
      await this.redis.incr(key);
    } catch (error) {
      this.logger.warn(`Cache incr failed: ${String(error)}`);
    }
  }

  onModuleDestroy() {
    this.redis.disconnect();
  }
}
