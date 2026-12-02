import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrdersService } from './orders.service';
import { Order, OrderStatus } from './schemas/order.schema';

const execResult = <T>(value: T) => ({
  exec: jest.fn().mockResolvedValue(value),
});

// Simula model.findById(id).populate(...).exec()
const populateResult = <T>(value: T) => ({
  populate: jest.fn().mockReturnValue(execResult(value)),
});

describe('OrdersService', () => {
  let service: OrdersService;

  const orderModel = {
    find: jest.fn(),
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
    it('returns all orders', async () => {
      orderModel.find.mockReturnValue(execResult([order]));

      await expect(service.findAll()).resolves.toEqual([order]);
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
