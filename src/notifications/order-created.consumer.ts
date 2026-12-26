import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Consumer, EachMessagePayload, Kafka } from 'kafkajs';
import { ProcessedEvent } from './schemas/processed-event.schema';
import { Model } from 'mongoose';
import { NotificationSender } from './senders/notifications.sender';
import { OrderCreatedEvent } from './dto/order-created.event';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { InjectModel } from '@nestjs/mongoose';
import { DeadLetterProducer } from './dead-letter.producer';
import { setTimeout } from 'node:timers/promises';
import { PinoLogger } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';

@Injectable()
export class OrderCreatedConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrderCreatedConsumer.name);
  private readonly consumer: Consumer;

  constructor(
    config: ConfigService,
    @InjectModel(ProcessedEvent.name)
    private readonly processedModel: Model<ProcessedEvent>,
    private readonly sender: NotificationSender,
    private readonly deadLetters: DeadLetterProducer,
    private readonly pino: PinoLogger,
  ) {
    const kafka = new Kafka({
      clientId: config.getOrThrow<string>('KAFKA_CLIENT_ID'),
      brokers: config.getOrThrow<string>('KAFKA_BROKERS').split(','),
    });
    this.consumer = kafka.consumer({ groupId: 'notifications-service' });
  }

  async onModuleInit() {
    try {
      await this.consumer.connect();
      await this.consumer.subscribe({
        topic: 'order.created',
        fromBeginning: true,
      });
      await this.consumer.run({
        eachMessage: (payload) => {
          const header = payload.message.headers?.['x-correlation-id'];
          return this.pino.runInContext(() => this.handle(payload), {
            bindings: { correlationId: header?.toString() ?? randomUUID() },
          });
        },
      });
    } catch (error) {
      this.logger.error('Consumer could not start', error);
    }
  }

  async onModuleDestroy() {
    await this.consumer.disconnect();
  }

  async handle(payload: EachMessagePayload) {
    const { topic, partition, message } = payload;
    const origin = { topic, partition };
    const event = await this.parse(message.value?.toString());
    if (!event) {
      await this.deadLetters.send(message, {
        ...origin,
        error: 'Invalid payload',
      });
      return;
    }

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await this.process(event);
        return;
      } catch (error) {
        this.logger.warn(`Attempt ${attempt} failed: ${String(error)}`);
        if (attempt === 3) {
          await this.deadLetters.send(message, {
            ...origin,
            error: String(error),
          });
          return;
        }
        await setTimeout(500 * 2 ** (attempt - 1));
        await payload.heartbeat();
      }
    }
  }

  private async process(event: OrderCreatedEvent) {
    try {
      await this.processedModel.create({ eventId: event.eventId });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return;
      throw error;
    }

    try {
      await this.sender.send(event.data);
    } catch (error) {
      await this.processedModel.deleteOne({ eventId: event.eventId });
      throw error;
    }
  }

  private async parse(value?: string): Promise<OrderCreatedEvent | null> {
    try {
      const event = plainToInstance(
        OrderCreatedEvent,
        JSON.parse(value ?? '') as object,
      );
      const errors = await validate(event);
      return errors.length === 0 ? event : null;
    } catch {
      return null;
    }
  }
}
