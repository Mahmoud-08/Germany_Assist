import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileBody } from '../profile/dto/profile.body';
import { openQuestionsOf } from '../programs/open-questions';
import { listSelect, sourceSelect } from '../programs/programs.service';
import { matchProgram } from './matching.engine';
import { fitsPreferences, groupResults } from './matching.results';

// The list card's columns, plus every requirement row with its source: the engine needs the
// rows to judge, the card only shows the confirmed admission test.
const matchSelect = {
  ...listSelect,
  requirementsCheckedAt: true,
  requirementsSources: true,
  stepsCheckedAt: true,
  stepsSources: true,
  extra: true,
  requirements: {
    select: {
      type: true,
      status: true,
      isCheckable: true,
      value: true,
      source: sourceSelect,
    },
  },
} satisfies Prisma.ProgramSelect;

@Injectable()
export class MatchingService {
  constructor(private readonly prisma: PrismaService) {}

  async match(profile: ProfileBody) {
    // Every program, in a stable order. Fine for a handful of programs; with a bulk import this
    // needs paging (the answer carries a source quote for every reason).
    const rows = await this.prisma.program.findMany({
      select: matchSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });

    const shown = rows.filter((row) => fitsPreferences(profile, row));

    const items = shown.map((row) => {
      const {
        requirements,
        requirementsCheckedAt,
        requirementsSources,
        stepsCheckedAt,
        stepsSources,
        extra,
        ...card
      } = row;
      // Two checks (GM-26c). A date means someone read every source for that part; the sources
      // say which pages (never one without the other).
      //   requirementsCheck: what the student HAS. Only this one reaches the engine.
      //   stepsCheck: what the student DOES. Shown on the page, never used for matching.
      const requirementsCheck = requirementsCheckedAt
        ? { checkedAt: requirementsCheckedAt, sources: requirementsSources }
        : null;
      const stepsCheck = stepsCheckedAt
        ? { checkedAt: stepsCheckedAt, sources: stepsSources }
        : null;
      const result = matchProgram(profile, {
        ...row,
        requirementsComplete: requirementsCheck !== null,
      });
      return {
        status: result.status,
        fieldFit: result.fieldFit,
        requirementsCheck,
        stepsCheck,
        openQuestions: openQuestionsOf(extra),
        // Same shape as a list card: only a confirmed admission test (status yes) is sent.
        program: {
          ...card,
          requirements: requirements
            .filter((r) => r.type === 'admission_test' && r.status === 'yes')
            .map((r) => ({ value: r.value })),
        },
        reasons: result.reasons,
      };
    });

    return {
      groups: groupResults(items),
      // The page says how many programs the profile's preferences left out, so a narrow
      // preference never looks like "the data has nothing".
      hiddenByPreferences: rows.length - shown.length,
    };
  }
}
