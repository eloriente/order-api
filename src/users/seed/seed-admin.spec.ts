import { Model } from 'mongoose';
import { verifyPassword } from '../../auth/password/password';
import { User } from '../schemas/user.schema';
import { seedAdmin } from './seed-admin';

describe('seedAdmin', () => {
  const findOne = jest.fn();
  const create = jest.fn<Promise<unknown>, [Record<string, string>]>();
  const model = { findOne, create } as unknown as Model<User>;
  const data = {
    name: 'Admin',
    email: 'Admin@Example.com',
    password: 'secret-123',
  };

  beforeEach(() => {
    findOne.mockReset().mockResolvedValue(null);
    create.mockReset();
  });

  it('creates an active admin with a hashed password', async () => {
    await expect(seedAdmin(model, data)).resolves.toBe('created');

    const [saved] = create.mock.calls[0];
    expect(saved).toMatchObject({
      email: 'admin@example.com',
      role: 'admin',
      status: 'active',
    });
    expect(saved).not.toHaveProperty('password');
    await expect(
      verifyPassword(data.password, saved.passwordHash),
    ).resolves.toBe(true);
  });

  it('does nothing when the admin already exists', async () => {
    findOne.mockResolvedValue({ role: 'admin' });

    await expect(seedAdmin(model, data)).resolves.toBe('exists');
    expect(create).not.toHaveBeenCalled();
  });

  it('does not promote an existing customer', async () => {
    findOne.mockResolvedValue({ role: 'customer' });

    await expect(seedAdmin(model, data)).rejects.toThrow('non-admin');
    expect(create).not.toHaveBeenCalled();
  });

  it('rejects missing or weak data before touching the database', async () => {
    await expect(seedAdmin(model, { password: 'short' })).rejects.toThrow(
      'name, email, password',
    );
    expect(findOne).not.toHaveBeenCalled();
  });
});
