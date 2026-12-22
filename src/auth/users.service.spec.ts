import { ConfigService } from '@nestjs/config';
import { Role } from './auth-user.interface';
import { UsersService } from './users.service';

describe('UsersService', () => {
  const raw = 'key-a:admin-1:admin, key-c:customer-1:customer';

  it('parse builds a map apiKey -> user', () => {
    const users = UsersService.parse(raw);

    expect(users.size).toBe(2);
    expect(users.get('key-a')).toEqual({ id: 'admin-1', role: Role.ADMIN });
    expect(users.get('key-c')).toEqual({
      id: 'customer-1',
      role: Role.CUSTOMER,
    });
  });

  it('findByApiKey resolves known keys and returns undefined otherwise', () => {
    const config = { getOrThrow: jest.fn().mockReturnValue(raw) };
    const service = new UsersService(config as unknown as ConfigService);

    expect(service.findByApiKey('key-c')?.id).toBe('customer-1');
    expect(service.findByApiKey('nope')).toBeUndefined();
  });
});
