import request from 'supertest';
import { createTestApp, TestApp } from './utils/create-app';

describe('Auth (e2e)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());
  const user = {
    name: 'Ada',
    email: 'ada@example.com',
    password: 'E2e-password-123',
  };

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  beforeEach(() => testApp.reset());

  afterAll(async () => {
    await testApp.app.close();
  });

  it('registers without returning the password hash', async () => {
    const response = await http().post('/auth/register').send(user).expect(201);

    expect(Object.keys(response.body as object).sort()).toEqual([
      'email',
      'id',
      'name',
    ]);
  });

  it('returns 409 for a repeated email', async () => {
    await http().post('/auth/register').send(user).expect(201);
    await http().post('/auth/register').send(user).expect(409);
  });

  it('returns 400 when trying to choose a role', () =>
    http()
      .post('/auth/register')
      .send({ ...user, role: 'admin' })
      .expect(400));

  it('returns 401 for a wrong password', async () => {
    await http().post('/auth/register').send(user).expect(201);

    await http()
      .post('/auth/login')
      .send({ email: user.email, password: 'wrong-password' })
      .expect(401);
  });

  it('returns 401 without a token or with an invalid one', async () => {
    await http().get('/orders').expect(401);
    await http()
      .get('/orders')
      .set('Authorization', 'Bearer not-a-token')
      .expect(401);
  });

  it('returns 403 with the wrong role', async () => {
    const token = await testApp.tokenFor('customer', user.email);

    await http()
      .delete('/products/000000000000000000000000')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    await http()
      .post('/products')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Keyboard', sku: 'KB-1', price: 1 })
      .expect(403);
  });
});
