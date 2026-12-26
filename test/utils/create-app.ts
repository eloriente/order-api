import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import {
  getOptionsToken,
  ThrottlerStorage,
  ThrottlerStorageService,
} from '@nestjs/throttler';
import { Connection } from 'mongoose';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { CacheService } from '../../src/cache/services/cache.service';
import { ResilientThrottlerStorage } from '../../src/common/throttler/resilient-throttler.storage';
import { OrderEventsProducer } from '../../src/kafka/order-events.producer';
import { DeadLetterProducer } from '../../src/notifications/dead-letter.producer';
import { OrderCreatedConsumer } from '../../src/notifications/order-created.consumer';
import { FakeCache } from './fake-cache';

export async function createTestApp() {
  const cache = new FakeCache();
  const orderEvents = { publish: jest.fn() };

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CacheService)
    .useValue(cache)
    .overrideProvider(OrderEventsProducer)
    .useValue(orderEvents)
    .overrideProvider(OrderCreatedConsumer)
    .useValue({})
    .overrideProvider(DeadLetterProducer)
    .useValue({})
    .overrideProvider(ThrottlerStorage)
    .useClass(ThrottlerStorageService)
    .compile();

  moduleRef
    .get<{ storage: ResilientThrottlerStorage }>(getOptionsToken(), {
      strict: false,
    })
    .storage.onModuleDestroy();

  const app: INestApplication<App> = moduleRef.createNestApplication();
  await app.init();

  const connection = app.get<Connection>(getConnectionToken());
  if (connection.host !== '127.0.0.1' || connection.name !== 'orders-e2e') {
    await app.close();
    throw new Error('Refusing to run against a non in-memory database');
  }
  await Promise.all(
    Object.values(connection.models).map((model) => model.init()),
  );

  const reset = async () => {
    jest.clearAllMocks();
    cache.clear();
    await Promise.all(
      Object.values(connection.collections).map((c) => c.deleteMany({})),
    );
  };

  const tokenFor = async (role: 'admin' | 'customer', email: string) => {
    const credentials = { email, password: 'E2e-password-123' };
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ name: 'E2E user', ...credentials })
      .expect(201);
    await connection
      .collection('users')
      .updateOne({ email }, { $set: { role } });
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send(credentials)
      .expect(200);
    return (response.body as { accessToken: string }).accessToken;
  };

  return { app, orderEvents, reset, tokenFor };
}

export type TestApp = Awaited<ReturnType<typeof createTestApp>>;
