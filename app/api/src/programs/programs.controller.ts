import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ListProgramsQuery } from './dto/list-programs.query';
import { ProgramsService } from './programs.service';

// Thin on purpose: it only speaks HTTP. Rules for input live in the DTO, database logic
// lives in the service.
@Controller('programs')
export class ProgramsController {
  constructor(private readonly programs: ProgramsService) {}

  @Get()
  list(@Query() query: ListProgramsQuery) {
    return this.programs.findAll(query);
  }

  // Declared before ':id' so "filters" is not read as a program id.
  @Get('filters')
  filters() {
    return this.programs.findFilters();
  }

  // ParseUUIDPipe rejects a malformed id with a 400 before we touch the database.
  @Get(':id')
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.programs.findOne(id);
  }
}
