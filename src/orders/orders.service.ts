import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import { Paginated } from '../common/interfaces/paginated.interface';
import { FindOrdersQueryDto } from './dto/find-orders-query.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { Order, OrderDocument } from './schemas/order.schema';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
  ) {}

  async findAll(query: FindOrdersQueryDto): Promise<Paginated<OrderDocument>> {
    const { page, limit, status, from, to } = query;

    const filter: QueryFilter<Order> = {};
    if (status) {
      filter.status = status;
    }
    // from inclusivo, to exclusivo: ?from=2026-12-01&to=2027-01-01 = todo diciembre
    if (from || to) {
      const createdAt: { $gte?: Date; $lt?: Date } = {};
      if (from) createdAt.$gte = from;
      if (to) createdAt.$lt = to;
      filter.createdAt = createdAt;
    }

    const [data, total] = await Promise.all([
      this.orderModel
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .exec(),
      this.orderModel.countDocuments(filter).exec(),
    ]);

    return { data, total, page, limit, totalPages: Math.ceil(total / limit) };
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
