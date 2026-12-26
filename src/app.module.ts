import { Logger, Module, ValidationPipe } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ProductsModule } from './products/products.module';
import { OrdersModule } from './orders/orders.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { KafkaModule } from './kafka/kafka.module';
import { NotificationsModule } from './notifications/notifications.module';
import { HealthModule } from './health/health.module';
import { CacheModule } from './cache/cache.module';
import Joi from 'joi';
import { ThrottlerModule } from '@nestjs/throttler';
import { ResilientThrottlerStorage } from './common/throttler/resilient-throttler.storage';
import Redis from 'ioredis';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: Joi.object({
        PORT: Joi.number().default(3000),
        MONGO_URI: Joi.string().required().uri(),
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_EXPIRES_IN: Joi.number().integer().positive().default(900),
        KAFKA_BROKERS: Joi.string().required(),
        KAFKA_CLIENT_ID: Joi.string().default('orders-api'),
        REDIS_URL: Joi.string().required().uri(),
        CACHE_TTL_SECONDS: Joi.number().integer().positive().default(60),
        THROTTLE_TTL_MS: Joi.number().integer().positive().default(60000),
        THROTTLE_LIMIT: Joi.number().integer().positive().default(100),
        AUTH_THROTTLE_LIMIT: Joi.number().integer().positive().default(5),
        ORDERS_THROTTLE_LIMIT: Joi.number().integer().positive().default(10),
      }),
    }),
    MongooseModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        uri: config.getOrThrow<string>('MONGO_URI'),
      }),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const logger = new Logger('ThrottlerRedis');
        const redis = new Redis(config.getOrThrow<string>('REDIS_URL'), {
          commandTimeout: 500,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
        });
        redis.on('error', (error) => logger.warn(error.message));

        return {
          throttlers: [
            {
              ttl: config.getOrThrow<number>('THROTTLE_TTL_MS'),
              limit: config.getOrThrow<number>('THROTTLE_LIMIT'),
            },
          ],
          storage: new ResilientThrottlerStorage(redis),
        };
      },
    }),
    AuthModule,
    ProductsModule,
    OrdersModule,
    UsersModule,
    KafkaModule,
    NotificationsModule,
    HealthModule,
    CacheModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    },
  ],
})
export class AppModule {}
