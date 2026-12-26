import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const ENV = app.get(ConfigService);
  app.enableShutdownHooks();
  await app.listen(ENV.getOrThrow<number>('PORT'));
}
void bootstrap();
