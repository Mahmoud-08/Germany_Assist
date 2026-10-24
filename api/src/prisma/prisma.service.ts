import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';

// One shared database client for the whole app. Nest creates it once and hands the same
// instance to every service that asks for it (dependency injection), so we keep a single
// connection pool instead of opening a new one per request.
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(config: ConfigService) {
    super({
      adapter: new PrismaPg({
        connectionString: config.getOrThrow<string>('DATABASE_URL'),
      }),
    });
  }

  // Runs when the app shuts down, so the pool closes cleanly.
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
