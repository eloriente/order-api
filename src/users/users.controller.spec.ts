import { Test } from '@nestjs/testing';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

describe('UsersController', () => {
  const users = { create: jest.fn() };
  let controller: UsersController;

  beforeEach(async () => {
    users.create.mockReset();

    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: users }],
    }).compile();

    controller = module.get(UsersController);
  });

  it('delegates registration to the service', async () => {
    const dto = {
      name: 'Ada',
      email: 'ada@example.com',
      password: 'secret-123',
    };
    const created = { id: '1', name: dto.name, email: dto.email };
    users.create.mockResolvedValue(created);

    await expect(controller.create(dto)).resolves.toBe(created);
    expect(users.create).toHaveBeenCalledWith(dto);
  });

  it('allows registration without authentication', () => {
    const handler = Object.getOwnPropertyDescriptor(
      UsersController.prototype,
      'create',
    )?.value as object;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
  });
});
