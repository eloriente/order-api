import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrderStatus } from './schemas/order.schema';

describe('OrdersController', () => {
  let controller: OrdersController;

  const ordersService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    updateStatus: jest.fn(),
    remove: jest.fn(),
  };

  const id = new Types.ObjectId();
  const order = { _id: id };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [{ provide: OrdersService, useValue: ordersService }],
    }).compile();

    controller = module.get<OrdersController>(OrdersController);
  });

  it('findAll delegates to the service', async () => {
    ordersService.findAll.mockResolvedValue([order]);

    await expect(controller.findAll()).resolves.toEqual([order]);
  });

  it('findOne passes the id to the service', async () => {
    ordersService.findOne.mockResolvedValue(order);

    await expect(controller.findOne(id)).resolves.toEqual(order);
    expect(ordersService.findOne).toHaveBeenCalledWith(id);
  });

  it('create passes the DTO to the service', async () => {
    const dto: CreateOrderDto = {
      items: [{ product: new Types.ObjectId().toHexString(), quantity: 2 }],
    };
    ordersService.create.mockResolvedValue(order);

    await expect(controller.create(dto)).resolves.toEqual(order);
    expect(ordersService.create).toHaveBeenCalledWith(dto);
  });

  it('updateStatus passes the id and DTO to the service', async () => {
    const dto: UpdateOrderStatusDto = { status: OrderStatus.PAID };
    ordersService.updateStatus.mockResolvedValue(order);

    await controller.updateStatus(id, dto);
    expect(ordersService.updateStatus).toHaveBeenCalledWith(id, dto);
  });

  it('remove passes the id to the service', async () => {
    ordersService.remove.mockResolvedValue(undefined);

    await expect(controller.remove(id)).resolves.toBeUndefined();
    expect(ordersService.remove).toHaveBeenCalledWith(id);
  });
});
