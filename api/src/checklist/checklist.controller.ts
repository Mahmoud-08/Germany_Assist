import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ChecklistService } from './checklist.service';
import { BuildChecklistBody } from './dto/build-checklist.body';

// Thin on purpose, like the programs controller. POST because the input is a body, but
// nothing is created, so we answer 200 and not 201.
@Controller('checklist')
export class ChecklistController {
  constructor(private readonly checklist: ChecklistService) {}

  @Post()
  @HttpCode(200)
  build(@Body() body: BuildChecklistBody) {
    return this.checklist.build(body);
  }
}
