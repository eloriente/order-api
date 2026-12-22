import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthUser, Role } from './auth-user.interface';

// Usuarios de prueba resueltos por API key, sin base de datos.
// Formato de API_USERS: "apiKey:userId:role,apiKey:userId:role"
// Con JWT, esta pieza se sustituiría por verificar el token.
@Injectable()
export class UsersService {
  private readonly usersByApiKey: Map<string, AuthUser>;

  constructor(config: ConfigService) {
    this.usersByApiKey = UsersService.parse(
      config.getOrThrow<string>('API_USERS'),
    );
  }

  findByApiKey(apiKey: string): AuthUser | undefined {
    return this.usersByApiKey.get(apiKey);
  }

  static parse(raw: string): Map<string, AuthUser> {
    return new Map(
      raw.split(',').map((entry) => {
        const [apiKey, id, role] = entry.trim().split(':');
        return [apiKey, { id, role: role as Role }];
      }),
    );
  }
}
