import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProfileBody } from '../profile/dto/profile.body';
import { openQuestionsOf } from '../programs/open-questions';
import { listSelect, sourceSelect } from '../programs/programs.service';
import { matchProgram } from './matching.engine';
import { MatchingQuery } from './dto/matching.query';
import { openItemsOf } from './matching.open-items';
import {
  fitsPreferences,
  groupResults,
  onlyOnYouCount,
  pageOfGroups,
  totalsOf,
} from './matching.results';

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

  async match(
    profile: ProfileBody,
    query: MatchingQuery = new MatchingQuery(),
  ) {
    // A page number means "of this group": without a status there is nothing to page.
    if (!query.status && query.page !== 1) {
      throw new BadRequestException('page needs a status');
    }

    // Every program is matched on every request (one query, then plain code), in a stable order;
    // only the answer is cut into pages, because it carries a source quote for every reason.
    const rows = await this.prisma.program.findMany({
      // Programs DAAD no longer lists are not matched (GM-28d).
      where: { delistedAt: null },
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
        // What is still open, by who has to act (the page shows it on "Partially eligible").
        openItems: openItemsOf(result.reasons),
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

    const groups = groupResults(items);
    return {
      groups: pageOfGroups(groups, query),
      // The full size of each group, so the page can say "Eligible (12)" and offer "show more".
      totals: totalsOf(groups),
      // How many of the partially eligible programs wait only for the student's own answers.
      onlyOnYou: onlyOnYouCount(groups.partially_eligible),
      page: query.page,
      limit: query.limit,
      // The page says how many programs the profile's preferences left out, so a narrow
      // preference never looks like "the data has nothing".
      hiddenByPreferences: rows.length - shown.length,
    };
  }
}
