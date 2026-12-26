import { MongoMemoryServer } from 'mongodb-memory-server';

export default async function globalSetup() {
  const server = await MongoMemoryServer.create();
  process.env.E2E_MONGO_URI = server.getUri('orders-e2e');
  (globalThis as { mongoServer?: MongoMemoryServer }).mongoServer = server;
}
