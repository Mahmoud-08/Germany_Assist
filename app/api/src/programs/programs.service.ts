import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LANGUAGE_FILTERS, ListProgramsQuery } from './dto/list-programs.query';
import { openQuestionsOf } from './open-questions';
import {
  buildUniversityDocuments,
  type UniversityDocuments,
} from './university-documents';

// GM-68: the extraction's facts start with prompt version 3 (the owner's 17-item checklist).
// Older runs used other document kinds, so they are not shown.
const FIRST_CHECKLIST_PROMPT = 3;

// GM-68: runs by these models are never shown (owner: quality first). In the 10-program pilot
// Flash-Lite found 55 document items where the better models found 92. Same list as
// scraper/src/extract/client.ts.
export const EXCLUDED_MODELS = ['gemini-3.5-flash-lite'];

// We pick exactly which columns leave the API (select), instead of returning whole rows.
// That keeps internal fields such as Source.contentHash private.

// Every fact shows where it came from: the page, the exact sentence, and when we read it.
export const sourceSelect = {
  select: { url: true, quote: true, fetchedAt: true },
} satisfies Prisma.SourceDefaultArgs;

// A light version of a program, for list cards. Exported so the matching results (GM-26) show
// the exact same card as the list page.
export const listSelect = {
  id: true,
  name: true,
  degreeType: true,
  areaOfStudy: true,
  category: true,
  specialties: true,
  teachingLanguages: true,
  studyModes: true,
  startTerms: true,
  durationSemesters: true,
  verificationStatus: true,
  university: { select: { id: true, name: true, city: true, type: true } },
  // Only a confirmed admission test (status yes) is shown as a tag on the card.
  requirements: {
    where: { type: 'admission_test', status: 'yes' },
    select: { value: true },
  },
} satisfies Prisma.ProgramSelect;

// Everything for the detail page. Rows are returned as they are in the database: choosing
// the Egyptian row (non_eu, else all) is not the API's job.
const detailSelect = {
  id: true,
  daadRef: true,
  // GM-28d: set when DAAD no longer lists the program. The page still opens (a saved shortlist
  // may point here) and says so.
  delistedAt: true,
  edition: true,
  name: true,
  degreeType: true,
  subjectGroup: true,
  areaOfStudy: true,
  category: true,
  specialties: true,
  subjects: true,
  teachingLanguages: true,
  studyModes: true,
  startTerms: true,
  durationSemesters: true,
  officialUrl: true,
  verificationStatus: true,
  requirementsCheckedAt: true,
  requirementsSources: true,
  stepsCheckedAt: true,
  stepsSources: true,
  extra: true,
  university: {
    select: { id: true, name: true, city: true, website: true, type: true },
  },
  source: sourceSelect,
  fees: {
    select: {
      id: true,
      kind: true,
      amount: true,
      currency: true,
      isApproximate: true,
      applicantGroup: true,
      per: true,
      validFor: true,
      status: true,
      lastVerifiedAt: true,
      source: sourceSelect,
    },
    orderBy: [{ kind: 'asc' }, { applicantGroup: 'asc' }],
  },
  requirements: {
    select: {
      id: true,
      type: true,
      value: true,
      status: true,
      isCheckable: true,
      lastVerifiedAt: true,
      source: sourceSelect,
    },
    orderBy: { type: 'asc' },
  },
  deadlines: {
    select: {
      id: true,
      intake: true,
      applicantGroup: true,
      opensMonth: true,
      opensDay: true,
      closesMonth: true,
      closesDay: true,
      applicationRoute: true,
      applicationUrl: true,
      source: sourceSelect,
    },
    orderBy: [{ intake: 'asc' }, { applicantGroup: 'asc' }],
  },
} satisfies Prisma.ProgramSelect;

// teachingLanguages holds the list DAAD gives, e.g. ['English'] or ['English', 'German'].
// "English only" must exclude German & English programs, so "has English" is not enough.
const LANGUAGE_CONDITION = {
  english_only: {
    teachingLanguages: { has: 'English' },
    NOT: { teachingLanguages: { has: 'German' } },
  },
  german_only: {
    teachingLanguages: { has: 'German' },
    NOT: { teachingLanguages: { has: 'English' } },
  },
  both: { teachingLanguages: { hasEvery: ['English', 'German'] } },
} satisfies Record<(typeof LANGUAGE_FILTERS)[number], Prisma.ProgramWhereInput>;

@Injectable()
export class ProgramsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListProgramsQuery) {
    const { category, specialty, language, intake, type, q, page, limit } =
      query;

    // Only the filters the caller sent become conditions. Several filters mean AND.
    const where: Prisma.ProgramWhereInput = {
      // Programs DAAD no longer lists are hidden, never deleted (GM-28d).
      delistedAt: null,
      ...(category && { category }),
      ...(specialty && { specialties: { hasSome: specialty } }),
      ...(language && LANGUAGE_CONDITION[language]),
      // Several intakes mean "starts in any of them" (OR), unlike different filters (AND).
      ...(intake && { startTerms: { hasSome: intake } }),
      ...(type && { university: { type: { in: type } } }),
      // Search matches the program name or the university name, ignoring case.
      ...(q && {
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { university: { name: { contains: q, mode: 'insensitive' } } },
        ],
      }),
    };

    // One round trip for both queries. Postgres defaults to read committed, so each query
    // sees what is committed when it starts: a row added between the two could make total
    // and page disagree by one. That is fine here, data only changes on seed or import.
    const [total, data] = await this.prisma.$transaction([
      this.prisma.program.count({ where }),
      this.prisma.program.findMany({
        where,
        select: listSelect,
        // name alone can tie, so id breaks the tie: pages never repeat or skip a row
        // name alone can tie, so id breaks the tie: pages never repeat or skip a row
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  // The options for the filter controls, with how many programs each has. Counts are over
  // ALL programs (not the current selection), so they do not jump around while filtering.
  async findFilters() {
    const programs = await this.prisma.program.findMany({
      where: { category: { not: null }, delistedAt: null },
      select: {
        category: true,
        specialties: true,
        university: { select: { type: true } },
      },
    });

    const categories = new Map<string, Map<string, number>>();
    const types = new Map<string, number>();
    for (const p of programs) {
      const specialties =
        categories.get(p.category!) ?? new Map<string, number>();
      for (const s of p.specialties)
        specialties.set(s, (specialties.get(s) ?? 0) + 1);
      categories.set(p.category!, specialties);
      types.set(p.university.type, (types.get(p.university.type) ?? 0) + 1);
    }

    const byValue = (a: { value: string }, b: { value: string }) =>
      a.value.localeCompare(b.value);
    return {
      categories: [...categories]
        .map(([value, specialties]) => ({
          value,
          count: programs.filter((p) => p.category === value).length,
          specialties: [...specialties]
            .map(([value, count]) => ({ value, count }))
            .sort(byValue),
        }))
        .sort(byValue),
      types: [...types]
        .map(([value, count]) => ({ value, count }))
        .sort(byValue),
    };
  }

  async findOne(id: string) {
    const program = await this.prisma.program.findUnique({
      where: { id },
      select: detailSelect,
    });
    if (!program) {
      throw new NotFoundException(`Program ${id} not found`);
    }
    // `extra` stays as stored; the open questions are also sent as a clean list for the page.
    return {
      ...program,
      openQuestions: openQuestionsOf(program.extra),
      universityDocuments: await this.universityDocuments(id),
    };
  }

  // GM-68: the documents read from the university's own pages, from the newest successful run.
  private async universityDocuments(
    programId: string,
  ): Promise<UniversityDocuments> {
    const run = await this.prisma.extraction.findFirst({
      where: {
        programId,
        status: 'succeeded',
        promptVersion: { gte: FIRST_CHECKLIST_PROMPT },
        model: { notIn: EXCLUDED_MODELS },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        finishedAt: true,
        model: true,
        facts: {
          where: { topic: { in: ['document', 'admissions_contact'] } },
          select: {
            topic: true,
            status: true,
            value: true,
            quote: true,
            pdfPage: true,
            pageVersion: {
              select: { fetchedAt: true, page: { select: { url: true } } },
            },
          },
        },
      },
    });
    return buildUniversityDocuments(
      run,
      (run?.facts ?? []).map((f) => ({
        topic: f.topic,
        status: f.status,
        value: f.value,
        quote: f.quote,
        pdfPage: f.pdfPage,
        url: f.pageVersion.page.url,
        fetchedAt: f.pageVersion.fetchedAt,
      })),
    );
  }
}
