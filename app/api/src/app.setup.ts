import {
  BadRequestException,
  INestApplication,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Groups the messages by field ("gpa", "english.score"), so a form can show a message next to the
// right question. Same messages as Nest's default, in the same order.
function messagesByField(
  errors: ValidationError[],
  path = '',
  out: Record<string, string[]> = {},
) {
  for (const e of errors) {
    const here = path ? `${path}.${e.property}` : e.property;
    const messages = Object.values(e.constraints ?? {});
    if (messages.length > 0) out[here] = messages;
    messagesByField(e.children ?? [], here, out);
  }
  return out;
}

// Everything that must be true for the real app AND for e2e tests: the same validation
// rules and the same CORS policy. main.ts calls it, and so do the tests, so a test can
// never pass against an app that is configured differently from production.
export function configureApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // Keeps the usual { message: string[] } and adds { fields } on top of it.
      exceptionFactory: (errors) => {
        const fields = messagesByField(errors);
        return new BadRequestException({
          statusCode: 400,
          error: 'Bad Request',
          message: Object.values(fields).flat(),
          fields,
        });
      },
    }),
  );
  const config = app.get(ConfigService);
  app.enableCors({
    origin: config.getOrThrow<string>('WEB_ORIGIN'),
  });
}
