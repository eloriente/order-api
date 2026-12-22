import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthUser, RequestWithUser } from '../auth-user.interface';

// Decorador de PARÁMETRO: @CurrentUser() user: AuthUser en un handler.
// createParamDecorator recibe (data, ctx): data es lo que pases entre
// paréntesis (no lo usamos) y ctx el mismo ExecutionContext que los guards.
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser | undefined =>
    ctx.switchToHttp().getRequest<RequestWithUser>().user,
);
