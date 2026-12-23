import { OrderDataDto } from '../dto/order-created.event';

export abstract class NotificationSender {
  abstract send(data: OrderDataDto): Promise<void>;
}
