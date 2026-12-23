import { Request } from 'express';

export enum Role {
  CUSTOMER = 'customer',
  ADMIN = 'admin',
}

export interface AuthUser {
  id: string;
  role: Role;
}

export interface RequestWithUser extends Request {
  user?: AuthUser;
}
