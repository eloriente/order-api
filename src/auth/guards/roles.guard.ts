import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RequestWithUser, Role } from '../auth-user.interface';
import { ROLES_KEY } from '../decorators/roles.decorator';

// AUTORIZACIÓN: ¿puedes hacer esto? -> 403 si tu rol no está permitido.
// Se ejecuta DESPUÉS de AuthGuard, así que request.user ya existe
// (salvo en rutas @Public()).
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!roles) return true;

    const { user } = context.switchToHttp().getRequest<RequestWithUser>();
    if (!user || !roles.includes(user.role)) {
      throw new ForbiddenException(`Requires role: ${roles.join(' or ')}`);
    }

    return true;
  }
}
