import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EachMessagePayload, Kafka } from 'kafkajs';
import { Model, Types } from 'mongoose';
import { PinoLogger } from 'nestjs-pino';
import { setTimeout } from 'node:timers/promises';
import { DeadLetterProducer } from './dead-letter.producer';
import { OrderCreatedConsumer } from './order-created.consumer';
import { ProcessedEvent } from './schemas/processed-event.schema';

jest.mock('kafkajs', () => ({ Kafka: jest.fn() }));
jest.mock('node:timers/promises', () => ({ setTimeout: jest.fn() }));

describe('OrderCreatedConsumer', () => {
  const processedModel = { create: jest.fn(), deleteOne: jest.fn() };
  const sender = { send: jest.fn() };
  const deadLetters = { send: jest.fn() };
  const heartbeat = jest.fn();
  const config = {
    getOrThrow: () => 'localhost:9092',
  } as unknown as ConfigService;

  const event = {
    eventId: '3f2b8c1e-9d4a-4f6b-8a2e-1c5d7e9f0a1b',
    occurredAt: '2026-12-23T10:00:00.000Z',
    version: 1,
    data: {
      orderId: new Types.ObjectId().toHexString(),
      userId: new Types.ObjectId().toHexString(),
      total: 9998,
      items: [
        {
          productId: new Types.ObjectId().toHexString(),
          quantity: 2,
          unitPrice: 4999,
        },
      ],
    },
  };

  const payload = (value: string | null): EachMessagePayload =>
    ({
      topic: 'order.created',
      partition: 1,
      message: {
        key: Buffer.from(event.data.orderId),
        value: value === null ? null : Buffer.from(value),
        offset: '7',
      },
      heartbeat,
    }) as unknown as EachMessagePayload;
  const valid = () => payload(JSON.stringify(event));
  const origin = { topic: 'order.created', partition: 1 };

  const kafkaConsumer = {
    connect: jest.fn(),
    subscribe: jest.fn(),
    run: jest.fn(),
  };
  const runInContext = jest.fn();
  const pino = { runInContext } as unknown as PinoLogger;

  let consumer: OrderCreatedConsumer;

  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(Kafka)
      .mockImplementation(
        () => ({ consumer: () => kafkaConsumer }) as unknown as Kafka,
      );
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    consumer = new OrderCreatedConsumer(
      config,
      processedModel as unknown as Model<ProcessedEvent>,
      sender,
      deadLetters as unknown as DeadLetterProducer,
      pino,
    );
  });

  afterEach(() => jest.restoreAllMocks());

  const consume = async (input: EachMessagePayload) => {
    await consumer.onModuleInit();
    const [[{ eachMessage }]] = kafkaConsumer.run.mock.calls as [
      [{ eachMessage: (p: EachMessagePayload) => Promise<void> }],
    ];
    await eachMessage(input);
  };

  it('restores the correlation id from the message header', async () => {
    const input = valid();
    input.message.headers = {
      'x-correlation-id': Buffer.from('request-12345'),
    };

    await consume(input);

    expect(runInContext).toHaveBeenCalledWith(expect.any(Function), {
      bindings: { correlationId: 'request-12345' },
    });
  });

  it('generates a correlation id when the header is missing', async () => {
    await consume(valid());

    expect(runInContext).toHaveBeenCalledWith(expect.any(Function), {
      bindings: {
        correlationId: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
      },
    });
  });

  it('records the event and sends one notification', async () => {
    await consumer.handle(valid());

    expect(processedModel.create).toHaveBeenCalledWith({
      eventId: event.eventId,
    });
    expect(sender.send).toHaveBeenCalledTimes(1);
    expect(sender.send).toHaveBeenCalledWith(event.data);
    expect(deadLetters.send).not.toHaveBeenCalled();
  });

  it('sends nothing for a duplicated event', async () => {
    processedModel.create.mockRejectedValue({ code: 11000 });

    await consumer.handle(valid());

    expect(sender.send).not.toHaveBeenCalled();
    expect(deadLetters.send).not.toHaveBeenCalled();
    expect(setTimeout).not.toHaveBeenCalled();
  });

  it.each([
    ['is empty', null],
    ['is not JSON', 'hello'],
    ['misses fields', JSON.stringify({ version: 1 })],
    ['has an unknown version', JSON.stringify({ ...event, version: 2 })],
    [
      'has a negative total',
      JSON.stringify({ ...event, data: { ...event.data, total: -1 } }),
    ],
  ])('sends the message straight to the DLQ when it %s', async (_, value) => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const input = payload(value);

    await consumer.handle(input);

    expect(deadLetters.send).toHaveBeenCalledWith(input.message, {
      ...origin,
      error: 'Invalid payload',
    });
    expect(processedModel.create).not.toHaveBeenCalled();
    expect(sender.send).not.toHaveBeenCalled();
  });

  it('retries a temporary failure until it succeeds', async () => {
    sender.send.mockRejectedValueOnce(new Error('smtp down'));

    await consumer.handle(valid());

    expect(sender.send).toHaveBeenCalledTimes(2);
    expect(processedModel.deleteOne).toHaveBeenCalledWith({
      eventId: event.eventId,
    });
    expect(setTimeout).toHaveBeenCalledWith(500);
    expect(heartbeat).toHaveBeenCalledTimes(1);
    expect(deadLetters.send).not.toHaveBeenCalled();
  });

  it('sends the message to the DLQ after three failed attempts', async () => {
    sender.send.mockRejectedValue(new Error('smtp down'));
    const input = valid();

    await consumer.handle(input);

    expect(sender.send).toHaveBeenCalledTimes(3);
    expect(jest.mocked(setTimeout).mock.calls).toEqual([[500], [1000]]);
    expect(deadLetters.send).toHaveBeenCalledTimes(1);
    expect(deadLetters.send).toHaveBeenCalledWith(input.message, {
      ...origin,
      error: 'Error: smtp down',
    });
  });

  it('retries when the event cannot be recorded', async () => {
    processedModel.create.mockRejectedValueOnce(new Error('db down'));

    await consumer.handle(valid());

    expect(processedModel.create).toHaveBeenCalledTimes(2);
    expect(sender.send).toHaveBeenCalledTimes(1);
  });

  it('fails if the DLQ is unavailable, so the offset is not committed', async () => {
    sender.send.mockRejectedValue(new Error('smtp down'));
    deadLetters.send.mockRejectedValue(new Error('broker down'));

    await expect(consumer.handle(valid())).rejects.toThrow('broker down');
  });
});
