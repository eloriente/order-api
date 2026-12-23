import { Module } from '@nestjs/common';
import { OrderCreatedConsumer } from './order-created.consumer';
import { MongooseModule } from '@nestjs/mongoose';
import {
  ProcessedEvent,
  ProcessedEventSchema,
} from './schemas/processed-event.schema';
import { NotificationSender } from './senders/notifications.sender';
import { LogNotificationsSender } from './senders/log-notifications.sender';
import { DeadLetterProducer } from './dead-letter.producer';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ProcessedEvent.name, schema: ProcessedEventSchema },
    ]),
  ],
  providers: [
    OrderCreatedConsumer,
    DeadLetterProducer,
    { provide: NotificationSender, useClass: LogNotificationsSender },
  ],
})
export class NotificationsModule {}
