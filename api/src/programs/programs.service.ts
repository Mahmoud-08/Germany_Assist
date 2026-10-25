import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LANGUAGE_FILTERS, ListProgramsQuery } from './dto/list-programs.query';

// We pick exactly which columns leave the API (select), instead of returning whole rows.
// That keeps internal fields such as Source.contentHash private.

// Every fact shows where it came from: the page, the exact sentence, and when we read it.
const sourceSelect = {
  select: { url: true, quote: true, fetchedAt: true },
} satisfies Prisma.SourceDefaultArgs;

// A light version of a program, for list cards.
const listSelect = {
  id: true,
  name: true,
  degreeType: true,
  areaOfStudy: true,
  teachingLanguages: true,
  studyModes: true,
  startTerms: true,
  durationSemesters: true,
  verificationStatus: true,
  university: { select: { id: true, name: true, city: true, type: true } },
} satisfies Prisma.ProgramSelect;

// Everything for the detail page. Rows are returned as they are in the database: choosing
// the Egyptian row (non_eu, else all) is not the API's job.
const detailSelect = {
  id: true,
  daadRef: true,
  edition: true,
  name: true,
  degreeType: true,
  subjectGroup: true,
  areaOfStudy: true,
  subjects: true,
  teachingLanguages: true,
  studyModes: true,
  startTerms: true,
  durationSemesters: true,
  officialUrl: true,
  verificationStatus: true,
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
    const { field, language, intake, page, limit } = query;

    // Only the filters the caller sent become conditions. Several filters mean AND.
    const where: Prisma.ProgramWhereInput = {
      ...(field && { areaOfStudy: { equals: field, mode: 'insensitive' } }),
      ...(language && LANGUAGE_CONDITION[language]),
      // Several intakes mean "starts in any of them" (OR), unlike different filters (AND).
      ...(intake && { startTerms: { hasSome: intake } }),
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

  async findOne(id: string) {
    const program = await this.prisma.program.findUnique({
      where: { id },
      select: detailSelect,
    });
    if (!program) {
      throw new NotFoundException(`Program ${id} not found`);
    }
    return program;
  }
}
