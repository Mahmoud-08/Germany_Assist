import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { Content } from '../content/content.schema';
import { PrismaService } from '../prisma/prisma.service';
import { buildChecklist } from './checklist.engine';
import { CONTENT } from './checklist.tokens';
import { BuildChecklistBody } from './dto/build-checklist.body';
import { toChecklistProgram } from './program-facts';

// Only the columns the mapping reads.
const factsSelect = {
  id: true,
  name: true,
  deadlines: { select: { applicantGroup: true, applicationRoute: true } },
  requirements: { select: { type: true, status: true } },
  requirementsCheckedAt: true,
};

@Injectable()
export class ChecklistService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CONTENT) private readonly content: Content,
  ) {}

  async build({ profile, programIds }: BuildChecklistBody) {
    const rows = await this.prisma.program.findMany({
      where: { id: { in: programIds } },
      select: factsSelect,
    });

    // A wrong id is a client mistake: say so, do not quietly build a shorter list.
    const found = new Set(rows.map((r) => r.id));
    const missing = programIds.filter((id) => !found.has(id));
    if (missing.length > 0) {
      throw new NotFoundException(`Programs not found: ${missing.join(', ')}`);
    }

    // Keep the order the client sent (the database returns rows in any order).
    const byId = new Map(rows.map((r) => [r.id, r]));
    const programs = programIds.map((id) => toChecklistProgram(byId.get(id)!));

    // The client sends the university key; the rating is looked up here and never leaves the
    // backend. 'other' or a missing key finds nothing, so the status stays unknown.
    const anabinStatus = this.content.universities.find(
      (u) => u.key === profile.university,
    )?.status;

    const checklist = buildChecklist({
      profile: { universityKind: profile.universityKind, anabinStatus },
      programs,
      content: this.content,
    });
    return { programs, ...checklist };
  }
}
