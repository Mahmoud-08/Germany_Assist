import { Module } from '@nestjs/common';
import { MatchingController } from './matching.controller';
import { MatchingService } from './matching.service';

// No need to import PrismaModule: it is global.
@Module({
  controllers: [MatchingController],
  providers: [MatchingService],
})
export class MatchingModule {}
