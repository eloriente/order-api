import request from 'supertest';
import { createTestApp, TestApp } from './utils/create-app';

describe('Products (e2e)', () => {
  let testApp: TestApp;
  let admin: string;
  const http = () => request(testApp.app.getHttpServer());
  const keyboard = { name: 'Keyboard', sku: 'kb-1', price: 4999, stock: 5 };

  const createProduct = async () => {
    const response = await http()
      .post('/products')
      .set('Authorization', admin)
      .send(keyboard)
      .expect(201);
    return (response.body as { _id: string })._id;
  };

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  beforeEach(async () => {
    await testApp.reset();
    admin = `Bearer ${await testApp.tokenFor('admin', 'admin@example.com')}`;
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  it('creates, reads, updates and deletes a product', async () => {
    const id = await createProduct();

    const read = await http().get(`/products/${id}`).expect(200);
    expect(read.body).toMatchObject({ sku: 'KB-1', price: 4999 });

    await http()
      .patch(`/products/${id}`)
      .set('Authorization', admin)
      .send({ price: 100 })
      .expect(200);
    await http()
      .delete(`/products/${id}`)
      .set('Authorization', admin)
      .expect(200);
    await http().get(`/products/${id}`).expect(404);
  });

  it('never serves stale data after a write', async () => {
    const id = await createProduct();
    await http().get(`/products/${id}`).expect(200);
    await http().get('/products').expect(200);

    await http()
      .patch(`/products/${id}`)
      .set('Authorization', admin)
      .send({ price: 100 })
      .expect(200);

    const one = await http().get(`/products/${id}`).expect(200);
    const list = await http().get('/products').expect(200);
    expect(one.body).toMatchObject({ price: 100 });
    expect(list.body).toMatchObject({ data: [{ price: 100 }] });
  });

  it('returns the same body from the database and from the cache', async () => {
    const id = await createProduct();

    const miss = await http().get(`/products/${id}`).expect(200);
    const hit = await http().get(`/products/${id}`).expect(200);

    expect(hit.body).toEqual(miss.body);
  });

  it('returns 400 for unknown fields and invalid ids', async () => {
    await http()
      .post('/products')
      .set('Authorization', admin)
      .send({ ...keyboard, color: 'red' })
      .expect(400);
    await http().get('/products/abc').expect(400);
  });

  it('returns 409 for a duplicate SKU', async () => {
    await createProduct();

    await http()
      .post('/products')
      .set('Authorization', admin)
      .send({ ...keyboard, sku: 'KB-1' })
      .expect(409);
  });
});
