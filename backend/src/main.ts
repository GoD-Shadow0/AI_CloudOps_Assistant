import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configure, validateEnvironment } from './configure';
async function bootstrap() {
  validateEnvironment(process.env);
  const app = configure(await NestFactory.create(AppModule));
  app.enableShutdownHooks();
  await app.listen(process.env.PORT || 3000, process.env.HOST || '0.0.0.0');
}
void bootstrap();
