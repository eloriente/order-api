import { getModelToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { verifyPassword } from '../auth/password/password';
import { User } from './schemas/user.schema';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const userModel = {
    create: jest.fn<Promise<unknown>, [Record<string, string>]>(),
  };
  const select = jest.fn();
  const findOne = jest.fn(() => ({ select }));
  const dto = { name: 'Ada', email: 'ada@example.com', password: 'secret-123' };
  let service: UsersService;

  beforeEach(async () => {
    userModel.create.mockReset();

    const module = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: getModelToken(User.name),
          useValue: { ...userModel, findOne },
        },
      ],
    }).compile();

    service = module.get(UsersService);
  });

  it('stores a hash instead of the password, leaving role and status to defaults', async () => {
    userModel.create.mockResolvedValue({ id: '1', ...dto });

    await service.create(dto);

    const [saved] = userModel.create.mock.calls[0];
    expect(Object.keys(saved).sort()).toEqual([
      'email',
      'name',
      'passwordHash',
    ]);
    expect(saved.passwordHash).not.toContain(dto.password);
    await expect(
      verifyPassword(dto.password, saved.passwordHash),
    ).resolves.toBe(true);
  });

  it('returns only id, name and email', async () => {
    userModel.create.mockResolvedValue({
      id: '1',
      name: dto.name,
      email: dto.email,
      passwordHash: 'salt:hash',
      role: 'customer',
    });

    await expect(service.create(dto)).resolves.toEqual({
      id: '1',
      name: dto.name,
      email: dto.email,
    });
  });

  it('propagates model errors such as a duplicated email', async () => {
    const error = Object.assign(new Error('duplicate key'), { code: 11000 });
    userModel.create.mockRejectedValue(error);

    await expect(service.create(dto)).rejects.toBe(error);
  });

  it('asks for the hidden password hash when searching by email', async () => {
    select.mockResolvedValue(null);

    await service.findByEmail(dto.email);

    expect(findOne).toHaveBeenCalledWith({ email: dto.email });
    expect(select).toHaveBeenCalledWith('+passwordHash');
  });
});
