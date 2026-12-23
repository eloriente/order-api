import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, QueryFilter, Types } from 'mongoose';
import { Paginated } from '../common/interfaces/paginated.interface';
import { FindOrdersQueryDto } from './dto/find-orders-query.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import {
  Order,
  OrderDocument,
  OrderItem,
  OrderStatus,
} from './schemas/order.schema';
import { ProductsService } from '../products/products.service';
import { ProductDocument } from '../products/schemas/product.schema';
import { canTransition } from './order-status.transitions';
import { AuthUser, Role } from '../auth/auth-user.interface';
import { OrderEventsProducer } from '../kafka/order-events.producer';
import { randomUUID } from 'node:crypto';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly orderEvents: OrderEventsProducer,
    private readonly productsService: ProductsService,
  ) {}

  async findAll(
    query: FindOrdersQueryDto,
    user: AuthUser,
  ): Promise<Paginated<OrderDocument>> {
    const { page, limit, status, from, to } = query;

    const filter: QueryFilter<Order> = this.ownerFilter(user);
    if (status) {
      filter.status = status;
    }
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

  async findOne(id: Types.ObjectId, user: AuthUser): Promise<OrderDocument> {
    const order = await this.orderModel
      .findOne({ _id: id, ...this.ownerFilter(user) })
      .populate('items.product', 'name sku')
      .exec();
    if (!order) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }
    return order;
  }

  async create(dto: CreateOrderDto, userId: string): Promise<OrderDocument> {
    const ids = dto.items.map((item) => item.product.toLowerCase());
    const products = await this.productsService.findByIds(ids);
    const productsById = new Map(products.map((p) => [p._id.toHexString(), p]));

    const missing = ids.filter((id) => !productsById.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(
        `Products not found: ${missing.join(', ')}`,
      );
    }

    const items: OrderItem[] = dto.items.map((item, i) => {
      const product = productsById.get(ids[i]) as ProductDocument;
      return {
        product: product._id,
        quantity: item.quantity,
        unitPrice: product.price,
      };
    });
    const total = items.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );

    const reserved: OrderItem[] = [];
    let order: OrderDocument;
    try {
      for (const item of items) {
        const ok = await this.productsService.decrementStock(
          item.product,
          item.quantity,
        );
        if (!ok) {
          throw new ConflictException(
            `Not enough stock for product ${item.product.toHexString()}`,
          );
        }
        reserved.push(item);
      }

      order = await this.orderModel.create({
        items,
        total,
        user: new Types.ObjectId(userId),
      });
    } catch (error) {
      await this.releaseStock(reserved);
      throw error;
    }
    await this.orderEvents.publish('order.created', order.id, {
      eventId: randomUUID(),
      occurredAt: new Date().toISOString(),
      version: 1,
      data: {
        orderId: order.id,
        userId,
        items: order.items.map((o) => ({
          productId: o.product.toString(),
          quantity: o.quantity,
          unitPrice: o.unitPrice,
        })),
        total: order.total,
      },
    });
    return order;
  }

  private ownerFilter(user: AuthUser): QueryFilter<Order> {
    return user.role === Role.ADMIN
      ? {}
      : { user: new Types.ObjectId(user.id) };
  }

  private async releaseStock(items: OrderItem[]): Promise<void> {
    const results = await Promise.allSettled(
      items.map((item) =>
        this.productsService.incrementStock(item.product, item.quantity),
      ),
    );
    results.forEach((result, i) => {
      if (result.status === 'rejected') {
        this.logger.error(
          `Could not release ${items[i].quantity} units of product ${items[i].product.toHexString()}`,
          result.reason instanceof Error ? result.reason.stack : undefined,
        );
      }
    });
  }

  async updateStatus(id: Types.ObjectId, dto: UpdateOrderStatusDto) {
    const order = await this.orderModel.findById(id).exec();
    if (!order) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }

    if (!canTransition(order.status, dto.status)) {
      throw new ConflictException(
        `Cannot change status from ${order.status} to ${dto.status}`,
      );
    }

    const updated = await this.orderModel.findOneAndUpdate(
      {
        _id: id,
        status: order.status,
      },
      {
        $set: { status: dto.status },
      },
      {
        returnDocument: 'after',
      },
    );

    if (!updated)
      throw new ConflictException('Order status changed, try again');

    if (dto.status === OrderStatus.CANCELLED) {
      await this.releaseStock(order.items);
    }

    return updated;
  }

  async remove(id: Types.ObjectId): Promise<void> {
    const deleted = await this.orderModel
      .findOneAndDelete({ _id: id, status: OrderStatus.CANCELLED })
      .exec();
    if (deleted) return;

    const exist = await this.orderModel.exists({ _id: id });
    if (!exist) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }
    throw new ConflictException('Only cancelled orders can be deleted');
  }
}
