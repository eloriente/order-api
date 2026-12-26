import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kafka, Producer } from 'kafkajs';
import { PinoLogger } from 'nestjs-pino';

@Injectable()
export class OrderEventsProducer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderEventsProducer.name);
  private readonly producer: Producer;

  constructor(
    config: ConfigService,
    private readonly pino: PinoLogger,
  ) {
    const kafka = new Kafka({
      clientId: config.getOrThrow<string>('KAFKA_CLIENT_ID'),
      brokers: config.getOrThrow<string>('KAFKA_BROKERS').split(','),
      connectionTimeout: 1000,
      retry: { retries: 2 },
    });
    this.producer = kafka.producer();
  }

  async onModuleInit() {
    try {
      await this.producer.connect();
    } catch (error) {
      this.logger.error('Kafka unavailable', error);
    }
  }

  async onModuleDestroy() {
    await this.producer.disconnect();
  }

  async publish(topic: string, key: string, payload: object) {
    try {
      await this.producer.connect();
      const { correlationId } = this.pino.logger.bindings();
      await this.producer.send({
        topic,
        messages: [
          {
            key,
            value: JSON.stringify(payload),
            headers: correlationId
              ? { 'x-correlation-id': String(correlationId) }
              : undefined,
          },
        ],
      });
    } catch (error) {
      this.logger.error(`Could not publish to ${topic}`, error);
    }
  }
}
