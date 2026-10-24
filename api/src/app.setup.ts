import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Everything that must be true for the real app AND for e2e tests: the same validation
// rules and the same CORS policy. main.ts calls it, and so do the tests, so a test can
// never pass against an app that is configured differently from production.
export function configureApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  const config = app.get(ConfigService);
  app.enableCors({
    origin: config.getOrThrow<string>('WEB_ORIGIN'),
  });
}
