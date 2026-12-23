import { ExecutionContext } from '@nestjs/common';
import { RequestWithUser } from '../auth-user.interface';

export function mockExecutionContext(
  request: Partial<RequestWithUser>,
): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}
