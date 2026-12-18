import { INestApplication, ValidationPipe } from '@nestjs/common';
export function validateEnvironment(env: NodeJS.ProcessEnv) {
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is required');
  if (!env.JWT_SECRET) throw new Error('JWT_SECRET is required');
  if (env.NODE_ENV === 'production') {
    for (const key of ['JWT_SECRET', 'AI_INTERNAL_TOKEN']) {
      if (
        !env[key] ||
        env[key].length < 32 ||
        env[key].startsWith('REPLACE_')
      ) {
        throw new Error(
          key + ' requires a random secret of at least 32 characters',
        );
      }
    }
  }
}
export function configure<T extends INestApplication>(app: T): T {
  app.enableCors({
    origin: (process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim()),
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  return app;
}
