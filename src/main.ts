import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { Logger } from 'nestjs-pino';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  const ENV = app.get(ConfigService);
  app.enableShutdownHooks();
  await app.listen(ENV.getOrThrow<number>('PORT'));
}
void bootstrap();
