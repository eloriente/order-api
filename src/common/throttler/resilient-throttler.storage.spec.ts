import { Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { ResilientThrottlerStorage } from './resilient-throttler.storage';

describe('ResilientThrottlerStorage', () => {
  const redis = new Redis({ lazyConnect: true });
  const call = jest.spyOn(redis, 'call');
  const disconnect = jest.spyOn(redis, 'disconnect');
  const storage = new ResilientThrottlerStorage(redis);
  const increment = () => storage.increment('ip', 60000, 5, 60000, 'default');

  const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();

  afterAll(() => {
    storage.onModuleDestroy();
    jest.restoreAllMocks();
  });

  it('returns the counters stored in Redis', async () => {
    call.mockResolvedValueOnce([6, 30000, 1, 30000]);

    await expect(increment()).resolves.toEqual({
      totalHits: 6,
      timeToExpire: 30,
      isBlocked: true,
      timeToBlockExpire: 30,
    });
  });

  it('lets the request through when Redis fails', async () => {
    call.mockRejectedValueOnce(new Error('down'));

    await expect(increment()).resolves.toMatchObject({ isBlocked: false });
    expect(warn).toHaveBeenCalled();
  });

  it('disconnects on shutdown', () => {
    storage.onModuleDestroy();

    expect(disconnect).toHaveBeenCalled();
  });
});
