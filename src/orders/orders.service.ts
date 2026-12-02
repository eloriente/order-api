import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { Order, OrderDocument } from './schemas/order.schema';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
  ) {}

  async findAll(): Promise<OrderDocument[]> {
    return this.orderModel.find().exec();
  }

  async findOne(id: Types.ObjectId): Promise<OrderDocument> {
    const order = await this.orderModel
      .findById(id)
      .populate('items.product', 'name sku')
      .exec();
    if (!order) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }
    return order;
  }

  async create(dto: CreateOrderDto): Promise<OrderDocument> {
    // Día 2: copiar unitPrice de cada producto, calcular total y validar stock
    return this.orderModel.create(dto);
  }

  async updateStatus(
    id: Types.ObjectId,
    dto: UpdateOrderStatusDto,
  ): Promise<OrderDocument> {
    const order = await this.orderModel
      .findByIdAndUpdate(id, dto, { new: true, runValidators: true })
      .exec();
    if (!order) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }
    return order;
  }

  async remove(id: Types.ObjectId): Promise<void> {
    const result = await this.orderModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }
  }
}
