import { MongoMemoryServer } from 'mongodb-memory-server';

export default async function globalTeardown() {
  await (globalThis as { mongoServer?: MongoMemoryServer }).mongoServer?.stop();
}
