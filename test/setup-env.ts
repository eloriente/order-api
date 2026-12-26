const uri = process.env.E2E_MONGO_URI;

if (!uri?.startsWith('mongodb://127.0.0.1:')) {
  throw new Error('E2E tests only run against the in-memory MongoDB');
}

Object.assign(process.env, {
  MONGO_URI: uri,
  JWT_SECRET: 'e2e-secret-only-for-tests-0123456789',
  JWT_EXPIRES_IN: '900',
  KAFKA_BROKERS: '127.0.0.1:1',
  KAFKA_CLIENT_ID: 'orders-api-e2e',
  REDIS_URL: 'redis://127.0.0.1:1',
  CACHE_TTL_SECONDS: '60',
  THROTTLE_LIMIT: '1000',
  AUTH_THROTTLE_LIMIT: '1000',
  ORDERS_THROTTLE_LIMIT: '1000',
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
});

jest.mock('mongodb/lib/runtime_adapters', () => ({
  resolveRuntimeAdapters: () =>
    Promise.resolve({ os: jest.requireActual<object>('os') }),
}));
