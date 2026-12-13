import {
  BadRequestException,
  INestApplication,
  ValidationError,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
// A CommonJS package (module.exports = function): this default import needs esModuleInterop,
// which tsconfig.json turns on since GM-41.
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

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
  // GM-57. Standard security headers on every answer (no sniffing of content types, no framing,
  // HSTS over https, and so on). Helmet's defaults; this is a JSON API, so nothing here needs tuning.
  app.use(helmet());
  // GM-57. Behind a reverse proxy every request seems to come from the proxy's address; rate limits
  // would then count ALL users as one. TRUST_PROXY = how many proxies to believe (see .env.example).
  // Unset means no proxy: req.ip is the real socket address.
  const proxies = config.get<number>('TRUST_PROXY') ?? 0;
  if (proxies > 0) (app as NestExpressApplication).set('trust proxy', proxies);
  // Reads the Cookie header into req.cookies (the refresh token, GM-41).
  app.use(cookieParser());
  app.enableCors({
    origin: config.getOrThrow<string>('WEB_ORIGIN'),
    // Lets the browser send and store cookies on calls from WEB_ORIGIN (fetch with
    // credentials: 'include'). Still only that one origin, never "*".
    credentials: true,
  });
}
