import { Body, Controller, Post } from '@nestjs/common';
import { UsersService } from './users.service';
import { Public } from '../auth/decorators/public.decorator';
import { CreateUserDto } from './dto/create-user.dto';

@Controller('auth')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Public()
  @Post('register')
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }
}
