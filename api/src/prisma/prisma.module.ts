import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';

// Global, like ConfigModule: registered once in AppModule, then any module can inject
// PrismaService without importing PrismaModule again.
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
