import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequestWithUser, Role } from '../auth-user.interface';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { mockExecutionContext } from '../testing/execution-context.mock';
import { UsersService } from '../users.service';
import { API_KEY_HEADER, AuthGuard } from './auth.guard';

describe('AuthGuard', () => {
  let reflector: { getAllAndOverride: jest.Mock };
  let usersService: { findByApiKey: jest.Mock };
  let guard: AuthGuard;

  beforeEach(() => {
    reflector = { getAllAndOverride: jest.fn() };
    usersService = { findByApiKey: jest.fn() };
    guard = new AuthGuard(
      reflector as unknown as Reflector,
      usersService as unknown as UsersService,
    );
  });

  it('lets @Public() routes through without an api key', () => {
    reflector.getAllAndOverride.mockReturnValue(true);

    expect(guard.canActivate(mockExecutionContext({ headers: {} }))).toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(IS_PUBLIC_KEY, [
      expect.any(Function),
      expect.any(Function),
    ]);
    expect(usersService.findByApiKey).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedException when the x-api-key header is missing', () => {
    const context = mockExecutionContext({ headers: {} });

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    expect(usersService.findByApiKey).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedException when the header is not a single string', () => {
    const context = mockExecutionContext({
      headers: { [API_KEY_HEADER]: ['a', 'b'] },
    });

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    expect(usersService.findByApiKey).not.toHaveBeenCalled();
  });

  it('throws UnauthorizedException when the api key is unknown', () => {
    const context = mockExecutionContext({
      headers: { [API_KEY_HEADER]: 'nope' },
    });

    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
    expect(usersService.findByApiKey).toHaveBeenCalledWith('nope');
  });

  it('attaches the resolved user to request.user and returns true', () => {
    const user = { id: 'admin-1', role: Role.ADMIN };
    usersService.findByApiKey.mockReturnValue(user);
    const request: Partial<RequestWithUser> = {
      headers: { [API_KEY_HEADER]: 'valid' },
    };

    expect(guard.canActivate(mockExecutionContext(request))).toBe(true);
    expect(request.user).toEqual(user);
  });
});
