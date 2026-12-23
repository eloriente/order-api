import {
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CreateOrderDto } from './dto/create-order.dto';
import { FindOrdersQueryDto } from './dto/find-orders-query.dto';
import { OrdersService } from './orders.service';
import { Role } from '../auth/auth-user.interface';
import { Order, OrderStatus } from './schemas/order.schema';
import { ProductsService } from '../products/products.service';
import { OrderEventsProducer } from '../kafka/order-events.producer';

const execResult = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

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

const populateResult = <T>(value: T) => ({
  populate: jest.fn().mockReturnValue(execResult(value)),
});

describe('OrdersService', () => {
  let service: OrdersService;

  const orderModel = {
    find: jest.fn(),
    countDocuments: jest.fn(),
    findById: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOneAndDelete: jest.fn(),
    exists: jest.fn(),
  };

  const productsService = {
    findByIds: jest.fn(),
    decrementStock: jest.fn(),
    incrementStock: jest.fn(),
  };

  const orderEvents = { publish: jest.fn() };

  const id = new Types.ObjectId();
  const productId = new Types.ObjectId();
  const userId = new Types.ObjectId().toHexString();
  const admin = { id: new Types.ObjectId().toHexString(), role: Role.ADMIN };
  const customer = { id: userId, role: Role.CUSTOMER };
  const own = { user: new Types.ObjectId(userId) };
  const order = {
    _id: id,
    items: [{ product: productId, quantity: 2, unitPrice: 4999 }],
    total: 9998,
    status: OrderStatus.PENDING,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: getModelToken(Order.name), useValue: orderModel },
        { provide: ProductsService, useValue: productsService },
        { provide: OrderEventsProducer, useValue: orderEvents },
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

      await expect(service.findAll(buildQuery(), admin)).resolves.toEqual({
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

      const result = await service.findAll(
        buildQuery({ page: 2, limit: 10 }),
        admin,
      );

      expect(chain.skip).toHaveBeenCalledWith(10);
      expect(chain.limit).toHaveBeenCalledWith(10);
      expect(result).toMatchObject({ total: 25, page: 2, totalPages: 3 });
    });

    it('sorts newest first with _id as tiebreaker', async () => {
      const chain = mockList();

      await service.findAll(buildQuery(), admin);

      expect(chain.sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    });

    it('filters by status', async () => {
      mockList();

      await service.findAll(buildQuery({ status: OrderStatus.PAID }), admin);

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

      await service.findAll(buildQuery(values), admin);

      expect(orderModel.find).toHaveBeenCalledWith({ createdAt });
    });

    it('combines status and date filters', async () => {
      mockList();

      await service.findAll(
        buildQuery({ status: OrderStatus.SHIPPED, from }),
        admin,
      );

      expect(orderModel.find).toHaveBeenCalledWith({
        status: OrderStatus.SHIPPED,
        createdAt: { $gte: from },
      });
    });
  });

  describe('findAll ownership', () => {
    beforeEach(() => {
      orderModel.find.mockReturnValue(findChain([order]));
      orderModel.countDocuments.mockReturnValue(execResult(1));
    });

    it('filters both the list and the count by owner for a customer', async () => {
      await service.findAll(buildQuery({ status: OrderStatus.PAID }), customer);

      const filter = { ...own, status: OrderStatus.PAID };
      expect(orderModel.find).toHaveBeenCalledWith(filter);
      expect(orderModel.countDocuments).toHaveBeenCalledWith(filter);
    });

    it('does not filter by owner for an admin', async () => {
      await service.findAll(buildQuery(), admin);

      expect(orderModel.find).toHaveBeenCalledWith({});
      expect(orderModel.countDocuments).toHaveBeenCalledWith({});
    });
  });

  describe('findOne', () => {
    it('returns the order when it exists', async () => {
      orderModel.findOne.mockReturnValue(populateResult(order));

      await expect(service.findOne(id, admin)).resolves.toEqual(order);
      expect(orderModel.findOne).toHaveBeenCalledWith({ _id: id });
    });

    it('throws NotFoundException when it does not exist', async () => {
      orderModel.findOne.mockReturnValue(populateResult(null));

      await expect(service.findOne(id, admin)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('populates the product name and SKU of each item', async () => {
      const query = populateResult(order);
      orderModel.findOne.mockReturnValue(query);

      await service.findOne(id, admin);

      expect(query.populate).toHaveBeenCalledWith('items.product', 'name sku');
    });

    it('restricts a customer to their own order', async () => {
      orderModel.findOne.mockReturnValue(populateResult(order));

      await service.findOne(id, customer);

      expect(orderModel.findOne).toHaveBeenCalledWith({ _id: id, ...own });
    });
  });

  describe('create', () => {
    const dto: CreateOrderDto = {
      items: [{ product: productId.toHexString(), quantity: 2 }],
    };

    it('loads all the products of the order in a single query', async () => {
      productsService.findByIds.mockResolvedValue([]);

      await service.create(dto, userId).catch(() => undefined);

      expect(productsService.findByIds).toHaveBeenCalledTimes(1);
      expect(productsService.findByIds).toHaveBeenCalledWith([
        productId.toHexString(),
      ]);
    });

    const keyboard = { _id: productId, price: 4999, stock: 10 };
    const mouseId = new Types.ObjectId();
    const mouse = { _id: mouseId, price: 1500, stock: 10 };
    const twoItems: CreateOrderDto = {
      items: [
        { product: productId.toHexString(), quantity: 2 },
        { product: mouseId.toHexString(), quantity: 3 },
      ],
    };

    const happyPath = () => {
      productsService.findByIds.mockResolvedValue([keyboard, mouse]);
      productsService.decrementStock.mockResolvedValue(true);
      productsService.incrementStock.mockResolvedValue(undefined);
      orderModel.create.mockImplementation((data: object) =>
        Promise.resolve({
          _id: id,
          id: id.toHexString(),
          status: OrderStatus.PENDING,
          ...data,
        }),
      );
    };

    it('throws BadRequestException listing the products that do not exist', async () => {
      productsService.findByIds.mockResolvedValue([keyboard]);

      const error = await service
        .create(twoItems, userId)
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as Error).message).toContain(mouseId.toHexString());
      expect(productsService.decrementStock).not.toHaveBeenCalled();
      expect(orderModel.create).not.toHaveBeenCalled();
      expect(orderEvents.publish).not.toHaveBeenCalled();
    });

    it('publishes order.created with the order id as key', async () => {
      happyPath();

      await service.create(twoItems, userId);

      expect(orderEvents.publish).toHaveBeenCalledTimes(1);
      expect(orderEvents.publish).toHaveBeenCalledWith(
        'order.created',
        id.toHexString(),
        {
          eventId: expect.any(String) as string,
          occurredAt: expect.any(String) as string,
          version: 1,
          data: {
            orderId: id.toHexString(),
            userId,
            total: 2 * 4999 + 3 * 1500,
            items: [
              {
                productId: productId.toHexString(),
                quantity: 2,
                unitPrice: 4999,
              },
              {
                productId: mouseId.toHexString(),
                quantity: 3,
                unitPrice: 1500,
              },
            ],
          },
        },
      );
    });

    it('accepts product ids in upper case', async () => {
      happyPath();

      await service.create(
        {
          items: [
            { product: productId.toHexString().toUpperCase(), quantity: 1 },
          ],
        },
        userId,
      );

      expect(productsService.findByIds).toHaveBeenCalledWith([
        productId.toHexString(),
      ]);
    });

    it('copies unitPrice from the product in the database', async () => {
      happyPath();

      const created = await service.create(twoItems, userId);

      expect(created.items).toEqual([
        { product: productId, quantity: 2, unitPrice: 4999 },
        { product: mouseId, quantity: 3, unitPrice: 1500 },
      ]);
    });

    it('computes total as sum of unitPrice * quantity', async () => {
      happyPath();

      const created = await service.create(twoItems, userId);

      expect(created.total).toBe(2 * 4999 + 3 * 1500);
    });

    it('stores the authenticated user as owner of the order', async () => {
      happyPath();

      await service.create(twoItems, userId);

      expect(orderModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ user: new Types.ObjectId(userId) }),
      );
    });

    it('reserves stock for every item', async () => {
      happyPath();

      await service.create(twoItems, userId);

      expect(productsService.decrementStock).toHaveBeenCalledTimes(2);
      expect(productsService.decrementStock).toHaveBeenCalledWith(productId, 2);
      expect(productsService.decrementStock).toHaveBeenCalledWith(mouseId, 3);
      expect(productsService.incrementStock).not.toHaveBeenCalled();
    });

    it('releases already reserved stock and throws ConflictException when an item has no stock', async () => {
      happyPath();
      productsService.decrementStock
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);

      await expect(service.create(twoItems, userId)).rejects.toThrow(
        ConflictException,
      );

      expect(productsService.incrementStock).toHaveBeenCalledTimes(1);
      expect(productsService.incrementStock).toHaveBeenCalledWith(productId, 2);
      expect(orderModel.create).not.toHaveBeenCalled();
      expect(orderEvents.publish).not.toHaveBeenCalled();
    });

    it('releases all reserved stock if saving the order fails', async () => {
      happyPath();
      const dbError = new Error('db down');
      orderModel.create.mockRejectedValue(dbError);

      await expect(service.create(twoItems, userId)).rejects.toBe(dbError);

      expect(productsService.incrementStock).toHaveBeenCalledWith(productId, 2);
      expect(productsService.incrementStock).toHaveBeenCalledWith(mouseId, 3);
      expect(orderEvents.publish).not.toHaveBeenCalled();
    });

    it('still throws the original error if releasing stock fails', async () => {
      happyPath();
      const logError = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => undefined);
      productsService.decrementStock
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false);
      productsService.incrementStock.mockRejectedValue(new Error('db down'));

      await expect(service.create(twoItems, userId)).rejects.toThrow(
        ConflictException,
      );
      expect(logError).toHaveBeenCalled();
      logError.mockRestore();
    });
  });

  describe('updateStatus', () => {
    type OrderDoc = Omit<typeof order, 'status'> & { status: OrderStatus };
    const orderDoc = (status: OrderStatus): OrderDoc => ({ ...order, status });

    const found = (doc: OrderDoc, next: OrderStatus) => {
      orderModel.findById.mockReturnValue(execResult(doc));
      orderModel.findOneAndUpdate.mockResolvedValue({ ...doc, status: next });
    };

    it('updates the status only if it has not changed since it was read', async () => {
      found(orderDoc(OrderStatus.PENDING), OrderStatus.PAID);

      const result = await service.updateStatus(id, {
        status: OrderStatus.PAID,
      });

      expect(result.status).toBe(OrderStatus.PAID);
      expect(orderModel.findOneAndUpdate).toHaveBeenCalledWith(
        { _id: id, status: OrderStatus.PENDING },
        { $set: { status: OrderStatus.PAID } },
        { returnDocument: 'after' },
      );
    });

    it('throws NotFoundException when it does not exist', async () => {
      orderModel.findById.mockReturnValue(execResult(null));

      await expect(
        service.updateStatus(id, { status: OrderStatus.PAID }),
      ).rejects.toThrow(NotFoundException);
    });

    it.each([
      [OrderStatus.SHIPPED, OrderStatus.PENDING],
      [OrderStatus.CANCELLED, OrderStatus.CANCELLED],
    ])('rejects %s -> %s without writing', async (from, to) => {
      orderModel.findById.mockReturnValue(execResult(orderDoc(from)));

      await expect(service.updateStatus(id, { status: to })).rejects.toThrow(
        ConflictException,
      );
      expect(orderModel.findOneAndUpdate).not.toHaveBeenCalled();
      expect(productsService.incrementStock).not.toHaveBeenCalled();
    });

    it('returns the stock of every item, by product id, when the order is cancelled', async () => {
      const otherProduct = new Types.ObjectId();
      const doc = {
        ...orderDoc(OrderStatus.PAID),
        items: [
          { product: productId, quantity: 2, unitPrice: 4999 },
          { product: otherProduct, quantity: 1, unitPrice: 1000 },
        ],
      };
      found(doc, OrderStatus.CANCELLED);
      productsService.incrementStock.mockResolvedValue(undefined);

      await service.updateStatus(id, { status: OrderStatus.CANCELLED });

      expect(productsService.incrementStock).toHaveBeenCalledTimes(2);
      expect(productsService.incrementStock).toHaveBeenCalledWith(productId, 2);
      expect(productsService.incrementStock).toHaveBeenCalledWith(
        otherProduct,
        1,
      );
    });

    it('returns the stock only once when two cancellations run at the same time', async () => {
      let stored = OrderStatus.PENDING;
      orderModel.findById.mockImplementation(() =>
        execResult(orderDoc(stored)),
      );
      orderModel.findOneAndUpdate.mockImplementation(
        (filter: { status: OrderStatus }) => {
          if (filter.status !== stored) return Promise.resolve(null);
          stored = OrderStatus.CANCELLED;
          return Promise.resolve(orderDoc(stored));
        },
      );
      productsService.incrementStock.mockResolvedValue(undefined);
      const cancel = () =>
        service.updateStatus(id, { status: OrderStatus.CANCELLED });

      const results = await Promise.allSettled([cancel(), cancel()]);

      expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected']);
      expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(
        ConflictException,
      );
      expect(productsService.incrementStock).toHaveBeenCalledTimes(1);
    });

    it('does not touch the stock for other transitions', async () => {
      found(orderDoc(OrderStatus.PENDING), OrderStatus.PAID);

      await service.updateStatus(id, { status: OrderStatus.PAID });

      expect(productsService.incrementStock).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes the order only if it is cancelled', async () => {
      orderModel.findOneAndDelete.mockReturnValue(execResult(order));

      await expect(service.remove(id)).resolves.toBeUndefined();
      expect(orderModel.findOneAndDelete).toHaveBeenCalledWith({
        _id: id,
        status: OrderStatus.CANCELLED,
      });
    });

    it('throws NotFoundException when it does not exist', async () => {
      orderModel.findOneAndDelete.mockReturnValue(execResult(null));
      orderModel.exists.mockResolvedValue(null);

      await expect(service.remove(id)).rejects.toThrow(NotFoundException);
    });

    it('throws ConflictException when the order is not cancelled', async () => {
      orderModel.findOneAndDelete.mockReturnValue(execResult(null));
      orderModel.exists.mockResolvedValue({ _id: id });

      await expect(service.remove(id)).rejects.toThrow(ConflictException);
    });
  });
});
