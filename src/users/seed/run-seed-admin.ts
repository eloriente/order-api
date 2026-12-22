import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { getModelToken } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AppModule } from '../../app.module';
import { User } from '../schemas/user.schema';
import { seedAdmin } from './seed-admin';

const logger = new Logger('SeedAdmin');

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    const config = app.get(ConfigService);
    const result = await seedAdmin(
      app.get<Model<User>>(getModelToken(User.name)),
      {
        name: config.get<string>('ADMIN_NAME'),
        email: config.get<string>('ADMIN_EMAIL'),
        password: config.get<string>('ADMIN_PASSWORD'),
      },
    );
    logger.log(result === 'created' ? 'Admin created' : 'Admin already exists');
  } finally {
    await app.close();
  }
}

run().catch((error: Error) => {
  logger.error(error.message);
  process.exitCode = 1;
});
