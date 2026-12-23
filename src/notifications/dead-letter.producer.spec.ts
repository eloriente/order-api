import { ConfigService } from '@nestjs/config';
import { Kafka, KafkaMessage } from 'kafkajs';
import { DeadLetterProducer } from './dead-letter.producer';

jest.mock('kafkajs', () => ({ Kafka: jest.fn() }));

describe('DeadLetterProducer', () => {
  const client = {
    connect: jest.fn(),
    send: jest.fn(),
    disconnect: jest.fn(),
  };
  const config = {
    getOrThrow: () => 'localhost:9092',
  } as unknown as ConfigService;
  const message = {
    key: Buffer.from('order-1'),
    value: Buffer.from('hello'),
    offset: '7',
  } as unknown as KafkaMessage;
  const origin = { topic: 'order.created', partition: 1, error: 'boom' };

  let producer: DeadLetterProducer;

  beforeEach(() => {
    jest.resetAllMocks();
    jest
      .mocked(Kafka)
      .mockImplementation(
        () => ({ producer: () => client }) as unknown as Kafka,
      );
    producer = new DeadLetterProducer(config);
  });

  it('keeps the original key and value and adds the origin as headers', async () => {
    await producer.send(message, origin);

    expect(client.send).toHaveBeenCalledWith({
      topic: 'order.created.dlq',
      messages: [
        {
          key: message.key,
          value: message.value,
          headers: {
            error: 'boom',
            originalTopic: 'order.created',
            partition: '1',
            offset: '7',
          },
        },
      ],
    });
  });

  it('propagates publishing errors', async () => {
    client.send.mockRejectedValue(new Error('broker down'));

    await expect(producer.send(message, origin)).rejects.toThrow('broker down');
  });

  it('disconnects on shutdown', async () => {
    await producer.onModuleDestroy();

    expect(client.disconnect).toHaveBeenCalled();
  });
});
