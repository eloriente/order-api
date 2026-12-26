import './utils/logging-env';
import { setImmediate } from 'node:timers/promises';
import { PinoLogger } from 'nestjs-pino';
import { symbols } from 'pino';
import request from 'supertest';
import { ProductsService } from '../src/products/products.service';
import { createTestApp, TestApp } from './utils/create-app';

type LogLine = {
  correlationId?: string;
  req?: { url: string };
  res?: { statusCode: number };
  responseTime?: number;
  err?: { message: string };
};

describe('Logging (e2e)', () => {
  let testApp: TestApp;
  let write: jest.SpyInstance;
  const http = () => request(testApp.app.getHttpServer());

  const output = async () => {
    await setImmediate();
    return (write.mock.calls as [string][]).map(([line]) => line).join('');
  };

  const lines = async () =>
    (await output())
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as LogLine);

  beforeAll(async () => {
    testApp = await createTestApp();
    const root = PinoLogger.root as unknown as Record<
      symbol,
      { write: (line: string) => void }
    >;
    write = jest
      .spyOn(root[symbols.streamSym], 'write')
      .mockImplementation(() => undefined);
  });

  beforeEach(() => testApp.reset());

  afterAll(async () => {
    write.mockRestore();
    await testApp.app.close();
  });

  it('logs method, path, status, duration and correlation id', async () => {
    await http()
      .get('/products')
      .set('x-correlation-id', 'request-12345')
      .expect('x-correlation-id', 'request-12345');

    const [line] = await lines();
    expect(line).toMatchObject({
      correlationId: 'request-12345',
      req: { method: 'GET', url: '/products' },
      res: { statusCode: 200 },
    });
    expect(line.responseTime).toEqual(expect.any(Number));
  });

  it('never writes tokens or cookies', async () => {
    const token = await testApp.tokenFor('customer', 'ada@example.com');
    write.mockClear();

    await http()
      .get('/orders')
      .set('Authorization', `Bearer ${token}`)
      .set('Cookie', 'session=top-secret-cookie')
      .expect(200);

    const logged = await output();
    expect(logged).toContain('[Redacted]');
    expect(logged).not.toContain(token);
    expect(logged).not.toContain('top-secret-cookie');
  });

  it('logs a server error once and hides it from the client', async () => {
    jest
      .spyOn(testApp.app.get(ProductsService), 'showProducts')
      .mockRejectedValueOnce(new Error('database exploded'));

    const response = await http().get('/products').expect(500);

    expect(JSON.stringify(response.body)).not.toContain('exploded');
    const failures = (await lines()).filter((line) => line.err);
    expect(failures).toHaveLength(1);
    expect(failures[0].err?.message).toBe('database exploded');
  });

  it('keeps health checks out of the access log', async () => {
    await http().get('/health/live').expect(200);

    await expect(output()).resolves.toBe('');
  });
});
