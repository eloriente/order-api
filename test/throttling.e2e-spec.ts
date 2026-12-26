import './utils/throttle-env';
import { setTimeout } from 'node:timers/promises';
import request from 'supertest';
import { createTestApp, TestApp } from './utils/create-app';

describe('Rate limiting (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());

  beforeEach(async () => {
    testApp = await createTestApp();
    await testApp.reset();
  });

  afterEach(async () => {
    await testApp.app.close();
  });

  const statuses = async (times: number, call: () => request.Test) => {
    const result: number[] = [];
    for (let i = 0; i < times; i++) {
      result.push((await call()).status);
    }
    return result;
  };

  it('returns 429 with Retry-After and allows requests again later', async () => {
    await expect(statuses(3, () => http().get('/products'))).resolves.toEqual([
      200, 200, 200,
    ]);

    const blocked = await http().get('/products').expect(429);
    expect(blocked.headers['retry-after']).toBeDefined();
    expect(blocked.body).toMatchObject({
      statusCode: 429,
      error: 'Too Many Requests',
      path: '/products',
    });

    await setTimeout(1100);
    await http().get('/products').expect(200);
  });

  it('limits login attempts', async () => {
    const attempt = () =>
      http()
        .post('/auth/login')
        .send({ email: 'ada@example.com', password: 'wrong-password' });

    await expect(statuses(6, attempt)).resolves.toEqual([
      401, 401, 401, 401, 401, 429,
    ]);
  });

  it('counts each user separately', async () => {
    const ada = await testApp.tokenFor('customer', 'ada@example.com');
    const bob = await testApp.tokenFor('customer', 'bob@example.com');
    const createAs = (token: string) => () =>
      http()
        .post('/orders')
        .set('Authorization', `Bearer ${token}`)
        .send({ items: [] });

    await expect(statuses(3, createAs(ada))).resolves.toEqual([400, 400, 429]);
    await expect(statuses(1, createAs(bob))).resolves.toEqual([400]);
  });

  it('never limits the health endpoints', async () => {
    await expect(
      statuses(10, () => http().get('/health/live')),
    ).resolves.toEqual(Array(10).fill(200));
  });
});
