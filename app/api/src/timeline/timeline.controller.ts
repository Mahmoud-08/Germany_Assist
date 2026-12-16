import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { BuildTimelineBody } from './dto/build-timeline.body';
import { TimelineService } from './timeline.service';

// Thin on purpose, like the checklist controller. POST because the input is a body, but
// nothing is created, so we answer 200 and not 201.
@Controller('timeline')
export class TimelineController {
  constructor(private readonly timeline: TimelineService) {}

  @Post()
  @HttpCode(200)
  build(@Body() body: BuildTimelineBody) {
    return this.timeline.build(body);
  }
}
