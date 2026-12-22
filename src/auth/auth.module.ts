import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthGuard } from './guards/auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { UsersService } from './users.service';

@Module({
  providers: [
    UsersService,
    // Guards globales. Se ejecutan EN ESTE ORDEN:
    // primero autenticación (401) y después autorización (403).
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
