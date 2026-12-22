import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { User } from './schemas/user.schema';
import { Model } from 'mongoose';
import { CreateUserDto } from './dto/create-user.dto';
import { hashPassword } from './password/password';

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
  ) {}

  async create({ name, email, password }: CreateUserDto) {
    const user = await this.userModel.create({
      name,
      email,
      passwordHash: await hashPassword(password),
    });
    return {
      id: user.id,
      name: user.name,
      email: user.email,
    };
  }
}
