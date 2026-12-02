import { IsEnum } from 'class-validator';
import { OrderStatus } from '../schemas/order.schema';

// Un pedido no se edita libremente: solo cambia de estado.
export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status!: OrderStatus;
}
