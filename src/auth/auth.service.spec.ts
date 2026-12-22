import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';
import { hashPassword } from './password/password';

describe('AuthService', () => {
  const users = { findByEmail: jest.fn() };
  const jwt = { signAsync: jest.fn() };
  const service = new AuthService(
    users as unknown as UsersService,
    jwt as unknown as JwtService,
  );
  const dto = { email: 'ada@example.com', password: 'secret-123' };
  let user: { id: string; role: string; passwordHash: string };

  beforeAll(async () => {
    user = {
      id: 'user-1',
      role: 'customer',
      passwordHash: await hashPassword(dto.password),
    };
  });

  beforeEach(() => {
    users.findByEmail.mockReset();
    jwt.signAsync.mockReset().mockResolvedValue('token');
  });

  it('returns a token carrying only sub and role', async () => {
    users.findByEmail.mockResolvedValue(user);

    await expect(service.login(dto)).resolves.toEqual({ accessToken: 'token' });
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: 'user-1',
      role: 'customer',
    });
  });

  it.each([
    ['an unknown email', false, dto.password],
    ['a wrong password', true, 'wrong-password'],
  ])('rejects %s with the same message', async (_case, found, password) => {
    users.findByEmail.mockResolvedValue(found ? user : null);

    await expect(service.login({ ...dto, password })).rejects.toThrow(
      new UnauthorizedException('Invalid credentials'),
    );
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });
});
