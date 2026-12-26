import request from 'supertest';
import { createTestApp, TestApp } from './utils/create-app';

describe('Orders (e2e)', () => {
  let testApp: TestApp;
  let admin: string;
  let customer: string;
  let keyboard: string;
  let mouse: string;
  const http = () => request(testApp.app.getHttpServer());

  const createProduct = async (sku: string, price: number, stock: number) => {
    const response = await http()
      .post('/products')
      .set('Authorization', admin)
      .send({ name: sku, sku, price, stock })
      .expect(201);
    return (response.body as { _id: string })._id;
  };

  const stockOf = async (id: string) => {
    const response = await http().get(`/products/${id}`).expect(200);
    return (response.body as { stock: number }).stock;
  };

  const order = (items: { product: string; quantity: number }[]) =>
    http().post('/orders').set('Authorization', customer).send({ items });

  const createOrder = async () => {
    const response = await order([{ product: keyboard, quantity: 2 }]).expect(
      201,
    );
    return (response.body as { _id: string })._id;
  };

  const setStatus = (id: string, status: string) =>
    http()
      .patch(`/orders/${id}/status`)
      .set('Authorization', admin)
      .send({ status });

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  beforeEach(async () => {
    await testApp.reset();
    admin = `Bearer ${await testApp.tokenFor('admin', 'admin@example.com')}`;
    customer = `Bearer ${await testApp.tokenFor('customer', 'ada@example.com')}`;
    keyboard = await createProduct('KB-1', 5000, 5);
    mouse = await createProduct('MS-1', 1000, 1);
  });

  afterAll(async () => {
    await testApp.app.close();
  });

  it('computes prices on the server, takes stock and publishes the event', async () => {
    const response = await order([
      { product: keyboard, quantity: 2 },
      { product: mouse, quantity: 1 },
    ]).expect(201);

    expect(response.body).toMatchObject({ total: 11000, status: 'PENDING' });
    await expect(stockOf(keyboard)).resolves.toBe(3);
    await expect(stockOf(mouse)).resolves.toBe(0);
    expect(testApp.orderEvents.publish).toHaveBeenCalledTimes(1);
  });

  it('returns 400 when the client sends a price', () =>
    http()
      .post('/orders')
      .set('Authorization', customer)
      .send({ items: [{ product: keyboard, quantity: 1, unitPrice: 1 }] })
      .expect(400));

  it('returns 409 and loses no stock when one product runs short', async () => {
    await order([
      { product: keyboard, quantity: 2 },
      { product: mouse, quantity: 2 },
    ]).expect(409);

    await expect(stockOf(keyboard)).resolves.toBe(5);
    await expect(stockOf(mouse)).resolves.toBe(1);
    expect(testApp.orderEvents.publish).not.toHaveBeenCalled();
  });

  it('moves from PENDING to PAID to SHIPPED and rejects going back', async () => {
    const id = await createOrder();

    await setStatus(id, 'SHIPPED').expect(409);
    await setStatus(id, 'PAID').expect(200);
    await setStatus(id, 'SHIPPED').expect(200);
    await setStatus(id, 'CANCELLED').expect(409);
  });

  it('returns the stock when an order is cancelled', async () => {
    const id = await createOrder();
    await expect(stockOf(keyboard)).resolves.toBe(3);

    await setStatus(id, 'CANCELLED').expect(200);

    await expect(stockOf(keyboard)).resolves.toBe(5);
  });

  it('hides an order from other customers', async () => {
    const id = await createOrder();
    const other = `Bearer ${await testApp.tokenFor('customer', 'bob@example.com')}`;

    await http().get(`/orders/${id}`).set('Authorization', other).expect(404);
    const list = await http()
      .get('/orders')
      .set('Authorization', other)
      .expect(200);
    expect(list.body).toMatchObject({ total: 0 });
    await http()
      .get(`/orders/${id}`)
      .set('Authorization', customer)
      .expect(200);
    await http().get(`/orders/${id}`).set('Authorization', admin).expect(200);
  });
});
