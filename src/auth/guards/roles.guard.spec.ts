import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../auth-user.interface';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { mockExecutionContext } from '../testing/execution-context.mock';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const customer = { id: 'customer-1', role: Role.CUSTOMER };
  let reflector: { getAllAndOverride: jest.Mock };
  let guard: RolesGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() };
    guard = new RolesGuard(reflector as unknown as Reflector);
  });

  it('returns true when the route has no @Roles()', () => {
    expect(guard.canActivate(mockExecutionContext({ user: customer }))).toBe(
      true,
    );
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_KEY, [
      expect.any(Function),
      expect.any(Function),
    ]);
  });

  it('throws ForbiddenException when there is no request.user', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN]);

    expect(() => guard.canActivate(mockExecutionContext({}))).toThrow(
      ForbiddenException,
    );
  });

  it("throws ForbiddenException when the user's role is not allowed", () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN]);

    expect(() =>
      guard.canActivate(mockExecutionContext({ user: customer })),
    ).toThrow(ForbiddenException);
  });

  it("returns true when the user's role is in the allowed list", () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN, Role.CUSTOMER]);

    expect(guard.canActivate(mockExecutionContext({ user: customer }))).toBe(
      true,
    );
  });
});
