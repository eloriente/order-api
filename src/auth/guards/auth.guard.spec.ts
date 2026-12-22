import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { RequestWithUser, Role } from '../auth-user.interface';
import { mockExecutionContext } from '../testing/execution-context.mock';
import { AuthGuard } from './auth.guard';

describe('AuthGuard', () => {
  const reflector = { getAllAndOverride: jest.fn() };
  // JwtService real: así se prueban firma, caducidad y algoritmo de verdad
  const jwt = new JwtService({
    secret: 'test-secret-test-secret-test-secret',
    signOptions: { algorithm: 'HS256' },
    verifyOptions: { algorithms: ['HS256'] },
  });
  const guard = new AuthGuard(reflector as unknown as Reflector, jwt);
  const payload = { sub: 'user-1', role: Role.ADMIN };
  const run = (authorization?: string) => {
    const request = { headers: { authorization } } as RequestWithUser;
    return {
      request,
      result: guard.canActivate(mockExecutionContext(request)),
    };
  };

  beforeEach(() => reflector.getAllAndOverride.mockReset());

  it('lets @Public() routes through without a token', async () => {
    reflector.getAllAndOverride.mockReturnValue(true);

    await expect(run().result).resolves.toBe(true);
  });

  it('attaches id and role to request.user for a valid token', async () => {
    const { request, result } = run(`Bearer ${jwt.sign(payload)}`);

    await expect(result).resolves.toBe(true);
    expect(request.user).toEqual({ id: 'user-1', role: Role.ADMIN });
  });

  it.each([
    ['a missing header', undefined],
    ['another scheme', `Basic ${jwt.sign(payload)}`],
    ['an empty token', 'Bearer '],
    ['a malformed token', 'Bearer nope'],
    ['a tampered token', `Bearer ${jwt.sign(payload)}x`],
    ['an expired token', `Bearer ${jwt.sign(payload, { expiresIn: -1 })}`],
    [
      'a token signed with another secret',
      `Bearer ${jwt.sign(payload, { secret: 'another-secret' })}`,
    ],
    [
      'a token signed with another algorithm',
      `Bearer ${jwt.sign(payload, { algorithm: 'HS512' })}`,
    ],
  ])('rejects %s', async (_case, header) => {
    await expect(run(header).result).rejects.toThrow(UnauthorizedException);
  });
});
