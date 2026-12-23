import { Test, TestingModule } from '@nestjs/testing';
import { Types } from 'mongoose';
import { Role } from '../auth/auth-user.interface';
import { CreateOrderDto } from './dto/create-order.dto';
import { FindOrdersQueryDto } from './dto/find-orders-query.dto';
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
  const user = { id: 'user-1', role: Role.CUSTOMER };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdersController],
      providers: [{ provide: OrdersService, useValue: ordersService }],
    }).compile();

    controller = module.get<OrdersController>(OrdersController);
  });

  it('findAll passes the query and the current user to the service', async () => {
    const query = new FindOrdersQueryDto();
    const page = { data: [order], total: 1, page: 1, limit: 20, totalPages: 1 };
    ordersService.findAll.mockResolvedValue(page);

    await expect(controller.findAll(query, user)).resolves.toEqual(page);
    expect(ordersService.findAll).toHaveBeenCalledWith(query, user);
  });

  it('findOne passes the id and the current user to the service', async () => {
    ordersService.findOne.mockResolvedValue(order);

    await expect(controller.findOne(id, user)).resolves.toEqual(order);
    expect(ordersService.findOne).toHaveBeenCalledWith(id, user);
  });

  it('create passes the DTO and the current user id to the service', async () => {
    const dto: CreateOrderDto = {
      items: [{ product: new Types.ObjectId().toHexString(), quantity: 2 }],
    };
    ordersService.create.mockResolvedValue(order);

    await expect(controller.create(dto, user)).resolves.toEqual(order);
    expect(ordersService.create).toHaveBeenCalledWith(dto, user.id);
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
