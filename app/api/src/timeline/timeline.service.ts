import { Injectable } from '@nestjs/common';
import { ChecklistService } from '../checklist/checklist.service';
import { PrismaService } from '../prisma/prisma.service';
import { todayIso } from './deadline-dates';
import { egyptianDeadline } from './program-deadline';
import { buildTimeline } from './timeline.engine';
import { BuildTimelineBody } from './dto/build-timeline.body';

// Only the columns the deadline rule reads.
const deadlineSelect = {
  id: true,
  deadlines: {
    select: {
      intake: true,
      applicantGroup: true,
      opensMonth: true,
      opensDay: true,
      closesMonth: true,
      closesDay: true,
    },
  },
};

@Injectable()
export class TimelineService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly checklist: ChecklistService,
  ) {}

  // `now` is a parameter so a test can pin the day; the controller never passes it.
  async build(body: BuildTimelineBody, now: Date = new Date()) {
    // The checklist service checks that every program exists (404 otherwise) and decides
    // which steps apply, so the timeline never disagrees with the checklist.
    const { steps, documents, notes } = await this.checklist.build(body);
    const checklist = { steps, documents, notes };

    const rows = await this.prisma.program.findMany({
      where: { id: { in: body.programIds } },
      select: deadlineSelect,
    });
    const byId = new Map(rows.map((r) => [r.id, r]));

    const timeline = buildTimeline({
      today: todayIso(now),
      checklist,
      programs: body.programIds.map((id) => ({
        id,
        deadline: egyptianDeadline(
          byId.get(id)?.deadlines ?? [],
          body.targetIntake,
        ),
      })),
      doneStepKeys: body.doneStepKeys,
    });
    return { targetIntake: body.targetIntake, ...timeline };
  }
}
