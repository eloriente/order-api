import request from 'supertest';
import { createTestApp, TestApp } from './utils/create-app';

describe('App and health (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  it('GET / is public', () => http().get('/').expect(200, 'Hello World!'));

  it('GET /health/live', () => http().get('/health/live').expect(200));

  it('GET /health/ready checks MongoDB', async () => {
    const response = await http().get('/health/ready').expect(200);

    expect(response.body).toMatchObject({
      details: { mongodb: { status: 'up' } },
    });
  });
});
