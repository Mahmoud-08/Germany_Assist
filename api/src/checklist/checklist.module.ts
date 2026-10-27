import { Module } from '@nestjs/common';
import { loadContent } from '../content/content.loader';
import { ChecklistController } from './checklist.controller';
import { ChecklistService } from './checklist.service';
import { CONTENT } from './checklist.tokens';

// The content files are read and validated once, when the app starts. A broken YAML file
// stops the boot instead of failing on the first request.
@Module({
  controllers: [ChecklistController],
  providers: [
    ChecklistService,
    { provide: CONTENT, useFactory: () => loadContent() },
  ],
})
export class ChecklistModule {}
