import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { Product } from '../../products/schemas/product.schema';

export enum OrderStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
  SHIPPED = 'SHIPPED',
  CANCELLED = 'CANCELLED',
}

@Schema({ _id: false })
export class OrderItem {
  @Prop({ type: Types.ObjectId, ref: Product.name, required: true })
  product!: Types.ObjectId;

  @Prop({ required: true, min: 1, validate: Number.isInteger })
  quantity!: number;

  @Prop({ required: true, min: 0, validate: Number.isInteger })
  unitPrice!: number;
}

@Schema({ timestamps: true })
export class Order {
  @Prop({
    type: [OrderItem],
    validate: {
      validator: (items: OrderItem[]) => items.length > 0,
      message: 'An order must have at least one item',
    },
  })
  items!: OrderItem[];

  @Prop({ required: true, min: 0, validate: Number.isInteger })
  total!: number;

  @Prop({
    type: String,
    enum: Object.values(OrderStatus),
    default: OrderStatus.PENDING,
  })
  status!: OrderStatus;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  user!: Types.ObjectId;
}

export type OrderDocument = HydratedDocument<Order>;
export const OrderSchema = SchemaFactory.createForClass(Order);

OrderSchema.index({ createdAt: -1, _id: -1 });
OrderSchema.index({ user: 1, createdAt: -1, _id: -1 });
OrderSchema.index({ status: 1, createdAt: -1, _id: -1 });
