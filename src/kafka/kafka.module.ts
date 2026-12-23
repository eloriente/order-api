import { Module } from '@nestjs/common';
import { OrderEventsProducer } from './order-events.producer';

@Module({
  providers: [OrderEventsProducer],
  exports: [OrderEventsProducer],
})
export class KafkaModule {}
