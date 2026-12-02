import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CreateOrderDto } from './dto/create-order.dto';
import { FindOrdersQueryDto } from './dto/find-orders-query.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrdersService } from './orders.service';
import { Order, OrderStatus } from './schemas/order.schema';

const execResult = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

// Simula model.find(filter).sort().skip().limit().exec()
const findChain = <T>(value: T[]) => {
  const chain = {
    sort: jest.fn(),
    skip: jest.fn(),
    limit: jest.fn(),
    exec: jest.fn().mockResolvedValue(value),
  };
  chain.sort.mockReturnValue(chain);
  chain.skip.mockReturnValue(chain);
  chain.limit.mockReturnValue(chain);
  return chain;
};

const buildQuery = (values: Partial<FindOrdersQueryDto> = {}) =>
  Object.assign(new FindOrdersQueryDto(), values);

// Simula model.findById(id).populate(...).exec()
const populateResult = <T>(value: T) => ({
  populate: jest.fn().mockReturnValue(execResult(value)),
});

describe('OrdersService', () => {
  let service: OrdersService;

  const orderModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    findByIdAndUpdate: jest.fn(),
    findByIdAndDelete: jest.fn(),
  };

  const id = new Types.ObjectId();
  // TODO (tú): completar con items, total y status cuando tengas el schema
  const order = { _id: id };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getModelToken(Order.name), useValue: orderModel },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  describe('findAll', () => {
    const mockList = (data: unknown[] = [order], total = data.length) => {
      const chain = findChain(data);
      orderModel.find.mockReturnValue(chain);
      orderModel.countDocuments.mockReturnValue(execResult(total));
      return chain;
    };

    it('returns a paginated response with defaults (page 1, limit 20)', async () => {
      const chain = mockList();

      await expect(service.findAll(buildQuery())).resolves.toEqual({
        data: [order],
        total: 1,
        page: 1,
        limit: 20,
        totalPages: 1,
      });
      expect(orderModel.find).toHaveBeenCalledWith({});
      expect(chain.skip).toHaveBeenCalledWith(0);
      expect(chain.limit).toHaveBeenCalledWith(20);
    });

    it('skips (page - 1) * limit and computes totalPages from the total', async () => {
      const chain = mockList([order], 25);

      const result = await service.findAll(buildQuery({ page: 2, limit: 10 }));

      expect(chain.skip).toHaveBeenCalledWith(10);
      expect(chain.limit).toHaveBeenCalledWith(10);
      expect(result).toMatchObject({ total: 25, page: 2, totalPages: 3 });
    });

    it('sorts newest first with _id as tiebreaker', async () => {
      const chain = mockList();

      await service.findAll(buildQuery());

      expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    });

    it('filters by status', async () => {
      mockList();

      await service.findAll(buildQuery({ status: OrderStatus.PAID }));

      const filter = { status: OrderStatus.PAID };
      expect(orderModel.find).toHaveBeenCalledWith(filter);
      expect(orderModel.countDocuments).toHaveBeenCalledWith(filter);
    });

    const from = new Date('2026-12-01');
    const to = new Date('2027-01-01');

    it.each([
      ['only from', { from }, { $gte: from }],
      ['only to (exclusive)', { to }, { $lt: to }],
      ['both', { from, to }, { $gte: from, $lt: to }],
    ])('filters by createdAt range (%s)', async (_label, values, createdAt) => {
      mockList();

      await service.findAll(buildQuery(values));

      expect(orderModel.find).toHaveBeenCalledWith({ createdAt });
    });

    it('combines status and date filters', async () => {
      mockList();

      await service.findAll(buildQuery({ status: OrderStatus.SHIPPED, from }));

      expect(orderModel.find).toHaveBeenCalledWith({
        status: OrderStatus.SHIPPED,
        createdAt: { $gte: from },
      });
    });
  });

  describe('findOne', () => {
    it('returns the order when it exists', async () => {
      orderModel.findById.mockReturnValue(populateResult(order));

      await expect(service.findOne(id)).resolves.toEqual(order);
      expect(orderModel.findById).toHaveBeenCalledWith(id);
    });

    it('throws NotFoundException when it does not exist', async () => {
      orderModel.findById.mockReturnValue(populateResult(null));

      await expect(service.findOne(id)).rejects.toThrow(NotFoundException);
    });

    it('populates the product name and SKU of each item', async () => {
      const query = populateResult(order);
      orderModel.findById.mockReturnValue(query);

      await service.findOne(id);

      expect(query.populate).toHaveBeenCalledWith('items.product', 'name sku');
    });
  });

  describe('create', () => {
    it('creates the order with the DTO data', async () => {
      const dto: CreateOrderDto = {
        items: [{ product: new Types.ObjectId().toHexString(), quantity: 2 }],
      };
      orderModel.create.mockResolvedValue(order);

      await expect(service.create(dto)).resolves.toEqual(order);
      expect(orderModel.create).toHaveBeenCalledWith(dto);
    });
  });

  describe('updateStatus', () => {
    const dto: UpdateOrderStatusDto = { status: OrderStatus.PAID };

    it('returns the updated order', async () => {
      orderModel.findByIdAndUpdate.mockReturnValue(execResult(order));

      await expect(service.updateStatus(id, dto)).resolves.toEqual(order);
      expect(orderModel.findByIdAndUpdate).toHaveBeenCalledWith(id, dto, {
        new: true,
        runValidators: true,
      });
    });

    it('throws NotFoundException when it does not exist', async () => {
      orderModel.findByIdAndUpdate.mockReturnValue(execResult(null));

      await expect(service.updateStatus(id, dto)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('deletes the order', async () => {
      orderModel.findByIdAndDelete.mockReturnValue(execResult(order));

      await expect(service.remove(id)).resolves.toBeUndefined();
      expect(orderModel.findByIdAndDelete).toHaveBeenCalledWith(id);
    });

    it('throws NotFoundException when it does not exist', async () => {
      orderModel.findByIdAndDelete.mockReturnValue(execResult(null));

      await expect(service.remove(id)).rejects.toThrow(NotFoundException);
    });
  });
});
