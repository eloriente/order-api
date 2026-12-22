import { Test } from '@nestjs/testing';
import { UsersService } from '../users/users.service';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { IS_PUBLIC_KEY } from './decorators/public.decorator';

describe('AuthController', () => {
  const auth = { login: jest.fn() };
  const users = { create: jest.fn() };
  let controller: AuthController;

  beforeEach(async () => {
    jest.resetAllMocks();

    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: UsersService, useValue: users },
      ],
    }).compile();

    controller = module.get(AuthController);
  });

  it('delegates registration to UsersService', async () => {
    const dto = { name: 'Ada', email: 'ada@example.com', password: 'x' };
    users.create.mockResolvedValue({ id: '1' });

    await expect(controller.register(dto)).resolves.toEqual({ id: '1' });
    expect(users.create).toHaveBeenCalledWith(dto);
  });

  it('delegates login to AuthService', async () => {
    const dto = { email: 'ada@example.com', password: 'x' };
    auth.login.mockResolvedValue({ accessToken: 'token' });

    await expect(controller.login(dto)).resolves.toEqual({
      accessToken: 'token',
    });
    expect(auth.login).toHaveBeenCalledWith(dto);
  });

  it.each(['register', 'login'])('%s is public', (method) => {
    const handler = Object.getOwnPropertyDescriptor(
      AuthController.prototype,
      method,
    )?.value as object;

    expect(Reflect.getMetadata(IS_PUBLIC_KEY, handler)).toBe(true);
  });
});
