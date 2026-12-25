import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import Redis from 'ioredis';
import { CacheService } from './cache.service';

const client = {
  on: jest.fn(),
  get: jest.fn(),
  set: jest.fn(),
  del: jest.fn(),
  incr: jest.fn(),
  disconnect: jest.fn(),
};

jest.mock('ioredis', () => ({
  __esModule: true,
  default: jest.fn(() => client),
}));

describe('CacheService', () => {
  let service: CacheService;

  const values: Record<string, unknown> = {
    CACHE_TTL_SECONDS: 60,
    REDIS_URL: 'redis://localhost:6379',
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CacheService,
        {
          provide: ConfigService,
          useValue: { getOrThrow: (key: string) => values[key] },
        },
      ],
    }).compile();

    service = module.get<CacheService>(CacheService);
  });

  it('connects with fail-fast options', () => {
    expect(Redis).toHaveBeenCalledWith('redis://localhost:6379', {
      commandTimeout: 500,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
    });
  });

  it('returns the parsed value on a hit', async () => {
    client.get.mockResolvedValue('{"name":"Teclado"}');

    await expect(service.get('key')).resolves.toEqual({ name: 'Teclado' });
  });

  it('returns null on a miss', async () => {
    client.get.mockResolvedValue(null);

    await expect(service.get('key')).resolves.toBeNull();
  });

  it('stores JSON with the configured TTL', async () => {
    await service.set('key', { price: 10 });

    expect(client.set).toHaveBeenCalledWith('key', '{"price":10}', 'EX', 60);
  });

  it('deletes and increments keys', async () => {
    await service.del('key');
    await service.incr('counter');

    expect(client.del).toHaveBeenCalledWith('key');
    expect(client.incr).toHaveBeenCalledWith('counter');
  });

  it('does not fail when Redis is down', async () => {
    const down = new Error('down');
    client.get.mockRejectedValueOnce(down);
    client.set.mockRejectedValueOnce(down);
    client.del.mockRejectedValueOnce(down);
    client.incr.mockRejectedValueOnce(down);

    await expect(service.get('key')).resolves.toBeNull();
    await expect(service.set('key', 1)).resolves.toBeUndefined();
    await expect(service.del('key')).resolves.toBeUndefined();
    await expect(service.incr('key')).resolves.toBeUndefined();
  });

  it('disconnects on module destroy', () => {
    service.onModuleDestroy();

    expect(client.disconnect).toHaveBeenCalled();
  });
});
