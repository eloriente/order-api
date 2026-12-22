import { Request } from 'express';

export enum Role {
  CUSTOMER = 'customer',
  ADMIN = 'admin',
}

// Lo que AuthGuard deja en request.user. Con JWT sería el payload verificado.
export interface AuthUser {
  id: string;
  role: Role;
}

// Request de Express con el usuario ya resuelto por AuthGuard
export interface RequestWithUser extends Request {
  user?: AuthUser;
}
