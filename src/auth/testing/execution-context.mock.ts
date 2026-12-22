import { ExecutionContext } from '@nestjs/common';
import { RequestWithUser } from '../auth-user.interface';

// Crea un ExecutionContext falso con la request que le pases.
// Los guards solo usan switchToHttp().getRequest(), getHandler() y getClass(),
// así que no hace falta simular nada más.
export function mockExecutionContext(
  request: Partial<RequestWithUser>,
): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}
