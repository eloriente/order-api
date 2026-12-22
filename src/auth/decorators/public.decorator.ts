import { SetMetadata } from '@nestjs/common';

// Ejemplo hecho: guarda el metadato { isPublic: true } en el handler o clase.
// AuthGuard lo lee con Reflector y, si está, deja pasar sin credenciales.
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
