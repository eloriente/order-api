import { Injectable, Logger } from '@nestjs/common';
import { OrderDataDto } from '../dto/order-created.event';
import { NotificationSender } from './notifications.sender';

@Injectable()
export class LogNotificationsSender extends NotificationSender {
  private readonly logger = new Logger(LogNotificationsSender.name);

  send(data: OrderDataDto): Promise<void> {
    this.logger.log(`Notification sent for order ${data.orderId}`);
    return Promise.resolve();
  }
}
