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

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    private readonly productsService: ProductsService,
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
    // 1) Cargar todos los productos del pedido en UNA consulta ($in).
    //    toLowerCase: un ObjectId en hex puede llegar en mayúsculas.
    const ids = dto.items.map((item) => item.product.toLowerCase());
    const products = await this.productsService.findByIds(ids);
    const productsById = new Map(products.map((p) => [p._id.toHexString(), p]));

    const missing = ids.filter((id) => !productsById.has(id));
    if (missing.length > 0) {
      throw new BadRequestException(
        `Products not found: ${missing.join(', ')}`,
      );
    }

    // 2) Líneas y total. El precio SIEMPRE sale de la BD, nunca del cliente.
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

    // 3) Reservar stock línea a línea (atómico por producto). Secuencial para
    //    saber exactamente qué hay que devolver si algo falla (compensación).
    const reserved: OrderItem[] = [];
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

      // 4) Guardar el pedido
      return await this.orderModel.create({ items, total });
    } catch (error) {
      // Compensación: devolver lo reservado y propagar el error original
      await this.releaseStock(reserved);
      throw error;
    }
  }

  /** Devuelve el stock de las líneas. Si una devolución falla, la registra y sigue. */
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

  async updateStatus(
    id: Types.ObjectId,
    dto: UpdateOrderStatusDto,
  ): Promise<OrderDocument> {
    const order = await this.orderModel.findById(id).exec();
    if (!order) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }

    if (!canTransition(order.status, dto.status)) {
      throw new ConflictException(
        `Cannot change status from ${order.status} to ${dto.status}`,
      );
    }

    // Al cancelar, devolver el stock de cada línea (id del PRODUCTO, no del pedido).
    // Riesgo conocido sin transacciones: si save() falla después, el stock ya
    // se devolvió con el pedido sin cancelar.
    if (dto.status === OrderStatus.CANCELLED) {
      await this.releaseStock(order.items);
    }

    order.status = dto.status;
    return order.save();
  }

  async remove(id: Types.ObjectId): Promise<void> {
    const result = await this.orderModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`Order ${id.toHexString()} not found`);
    }
  }
}
