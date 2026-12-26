import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, KafkaMessage, Producer } from 'kafkajs';

@Injectable()
export class DeadLetterProducer implements OnModuleDestroy {
  private readonly producer: Producer;

  constructor(config: ConfigService) {
    const kafka = new Kafka({
      clientId: config.getOrThrow<string>('KAFKA_CLIENT_ID'),
      brokers: config.getOrThrow<string>('KAFKA_BROKERS').split(','),
      connectionTimeout: 1000,
      retry: { retries: 2 },
    });
    this.producer = kafka.producer();
  }

  async send(
    message: KafkaMessage,
    origin: { topic: string; partition: number; error: string },
  ): Promise<void> {
    await this.producer.connect();
    await this.producer.send({
      topic: `${origin.topic}.dlq`,
      messages: [
        {
          key: message.key,
          value: message.value,
          headers: {
            ...message.headers,
            error: origin.error,
            originalTopic: origin.topic,
            partition: String(origin.partition),
            offset: message.offset,
          },
        },
      ],
    });
  }

  async onModuleDestroy() {
    await this.producer.disconnect();
  }
}
