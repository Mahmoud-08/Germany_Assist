import { Module } from '@nestjs/common';
import { ChecklistModule } from '../checklist/checklist.module';
import { TimelineController } from './timeline.controller';
import { TimelineService } from './timeline.service';

@Module({
  imports: [ChecklistModule],
  controllers: [TimelineController],
  providers: [TimelineService],
})
export class TimelineModule {}
