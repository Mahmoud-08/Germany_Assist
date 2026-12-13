import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const HOUR_MS = 60 * 60 * 1000;

// GM-57. A session row is only deleted when someone logs out or tries an expired token, so rows of
// people who simply never came back would pile up forever. Once an hour we
// delete the expired ones. A plain setInterval: no scheduler package for one small job.
// unref() lets the process exit even while the timer is pending, and onModuleDestroy clears it,
// so a test app that closes never leaves a timer behind.
@Injectable()
export class SessionCleanupService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SessionCleanupService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.run(), HOUR_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  // Public so a test can call it directly. Never throws: a failed cleanup is logged and retried
  // next hour, it must not crash the server.
  async run(): Promise<number> {
    try {
      const { count } = await this.prisma.session.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
      if (count > 0) this.logger.log(`Removed ${count} expired session(s)`);
      return count;
    } catch (e) {
      this.logger.error('Session cleanup failed', e as Error);
      return 0;
    }
  }
}
