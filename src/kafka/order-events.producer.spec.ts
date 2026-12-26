import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka } from 'kafkajs';
import { PinoLogger } from 'nestjs-pino';
import { OrderEventsProducer } from './order-events.producer';

jest.mock('kafkajs', () => ({ Kafka: jest.fn() }));

describe('OrderEventsProducer', () => {
  const client = {
    connect: jest.fn(),
    send: jest.fn(),
    disconnect: jest.fn(),
  };
  const env: Record<string, string> = {
    KAFKA_CLIENT_ID: 'orders-api',
    KAFKA_BROKERS: 'kafka-1:9092,kafka-2:9092',
  };
  const config = {
    getOrThrow: (key: string) => env[key],
  } as unknown as ConfigService;

  const bindings = jest.fn();
  const pino = { logger: { bindings } } as unknown as PinoLogger;

  let producer: OrderEventsProducer;
  let logError: jest.SpyInstance;

  beforeEach(() => {
    jest.resetAllMocks();
    bindings.mockReturnValue({});
    jest
      .mocked(Kafka)
      .mockImplementation(
        () => ({ producer: () => client }) as unknown as Kafka,
      );
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    producer = new OrderEventsProducer(config, pino);
  });

  afterEach(() => logError.mockRestore());

  it('configures the client from the environment with bounded retries', () => {
    expect(Kafka).toHaveBeenCalledWith({
      clientId: 'orders-api',
      brokers: ['kafka-1:9092', 'kafka-2:9092'],
      connectionTimeout: 1000,
      retry: { retries: 2 },
    });
  });

  it('does not stop the app when Kafka is down at startup', async () => {
    client.connect.mockRejectedValue(new Error('broker down'));

    await expect(producer.onModuleInit()).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalled();
  });

  it('connects before sending the payload as JSON', async () => {
    await producer.publish('order.created', 'order-1', { version: 1 });

    expect(client.connect).toHaveBeenCalled();
    expect(client.send).toHaveBeenCalledWith({
      topic: 'order.created',
      messages: [{ key: 'order-1', value: '{"version":1}' }],
    });
  });

  it('sends the correlation id as a header, not in the payload', async () => {
    bindings.mockReturnValue({ correlationId: 'request-12345' });

    await producer.publish('order.created', 'order-1', { version: 1 });

    expect(client.send).toHaveBeenCalledWith({
      topic: 'order.created',
      messages: [
        {
          key: 'order-1',
          value: '{"version":1}',
          headers: { 'x-correlation-id': 'request-12345' },
        },
      ],
    });
  });

  it.each(['connect', 'send'] as const)(
    'logs and does not throw when %s fails',
    async (method) => {
      client[method].mockRejectedValue(new Error('broker down'));

      await expect(
        producer.publish('order.created', 'order-1', {}),
      ).resolves.toBeUndefined();
      expect(logError).toHaveBeenCalled();
    },
  );

  it('disconnects on shutdown', async () => {
    await producer.onModuleDestroy();

    expect(client.disconnect).toHaveBeenCalled();
  });
});
