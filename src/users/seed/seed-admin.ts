import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Model } from 'mongoose';
import { Role } from '../../auth/auth-user.interface';
import { CreateUserDto } from '../dto/create-user.dto';
import { hashPassword } from '../../auth/password/password';
import { User, USER_STATUS } from '../schemas/user.schema';

// Idempotente: si el admin ya existe no toca nada (tampoco su contraseña)
export async function seedAdmin(
  userModel: Model<User>,
  data: Partial<CreateUserDto>,
): Promise<'created' | 'exists'> {
  const dto = plainToInstance(CreateUserDto, data);
  const errors = await validate(dto);
  if (errors.length > 0) {
    const fields = errors.map((error) => error.property).join(', ');
    throw new Error(`Invalid admin data: ${fields}`);
  }

  const email = dto.email.toLowerCase();
  const existing = await userModel.findOne({ email });
  if (existing) {
    // Nunca promociona una cuenta registrada por otra vía
    if (existing.role !== Role.ADMIN) {
      throw new Error('That email already belongs to a non-admin user');
    }
    return 'exists';
  }

  await userModel.create({
    name: dto.name,
    email,
    passwordHash: await hashPassword(dto.password),
    role: Role.ADMIN,
    status: USER_STATUS.ACTIVE,
  });
  return 'created';
}
