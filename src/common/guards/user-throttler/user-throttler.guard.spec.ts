import { Reflector } from '@nestjs/core';
import { ThrottlerStorageService } from '@nestjs/throttler';
import { RequestWithUser, Role } from '../../../auth/auth-user.interface';
import { UserThrottlerGuard } from './user-throttler.guard';

describe('UserThrottlerGuard', () => {
  const guard = new UserThrottlerGuard(
    [],
    new ThrottlerStorageService(),
    new Reflector(),
  );

  const track = (request: Partial<RequestWithUser>) =>
    (
      guard as unknown as {
        getTracker(req: Partial<RequestWithUser>): Promise<string>;
      }
    ).getTracker(request);

  it('tracks authenticated requests by user id', async () => {
    const user = { id: 'user-1', role: Role.CUSTOMER };

    await expect(track({ user, ip: '10.0.0.1' })).resolves.toBe('user-1');
  });

  it('tracks anonymous requests by IP', async () => {
    await expect(track({ ip: '10.0.0.1' })).resolves.toBe('10.0.0.1');
  });

  it('falls back when there is no user and no IP', async () => {
    await expect(track({})).resolves.toBe('unknown');
  });
});
