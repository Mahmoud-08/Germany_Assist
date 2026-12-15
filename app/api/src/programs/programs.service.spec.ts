import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { ListProgramsQuery } from './dto/list-programs.query';
import { ProgramsService } from './programs.service';

// Unit test: PrismaService is replaced by a fake, so no database is needed. We check the
// QUERY the service builds (the where clause, paging) and how it shapes the answer.
describe('ProgramsService', () => {
  let service: ProgramsService;

  const prisma = {
    program: {
      count: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    extraction: { findFirst: jest.fn() },
    // the real $transaction receives the already-started queries and waits for all of them
    $transaction: jest.fn((queries: Promise<unknown>[]) =>
      Promise.all(queries),
    ),
  };

  // new ListProgramsQuery() has the defaults (page 1, limit 20), like the real pipe gives
  const query = (overrides: Partial<ListProgramsQuery> = {}) =>
    Object.assign(new ListProgramsQuery(), overrides);

  beforeEach(async () => {
    jest.clearAllMocks();
    prisma.program.count.mockResolvedValue(5);
    prisma.program.findMany.mockResolvedValue([]);
    prisma.extraction.findFirst.mockResolvedValue(null);

    const moduleRef = await Test.createTestingModule({
      providers: [
        ProgramsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(ProgramsService);
  });

  describe('findAll', () => {
    it('only hides programs DAAD no longer lists when no filter is sent', async () => {
      await service.findAll(query());

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { delistedAt: null },
          skip: 0,
          take: 20,
        }),
      );
      expect(prisma.program.count).toHaveBeenCalledWith({
        where: { delistedAt: null },
      });
    });

    it('filters category exactly, and several specialties mean any of them', async () => {
      await service.findAll(
        query({
          category: 'Computer Science',
          specialty: ['Artificial Intelligence', 'Cybersecurity'],
        }),
      );

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            delistedAt: null,
            category: 'Computer Science',
            specialties: {
              hasSome: ['Artificial Intelligence', 'Cybersecurity'],
            },
          },
        }),
      );
    });

    it('filters institution type through the university', async () => {
      await service.findAll(query({ type: ['applied_sciences'] }));

      expect(prisma.program.count).toHaveBeenCalledWith({
        where: {
          delistedAt: null,
          university: { type: { in: ['applied_sciences'] } },
        },
      });
    });

    it('searches program name or university name, ignoring case', async () => {
      await service.findAll(query({ q: 'bonn' }));

      expect(prisma.program.count).toHaveBeenCalledWith({
        where: {
          delistedAt: null,
          OR: [
            { name: { contains: 'bonn', mode: 'insensitive' } },
            { university: { name: { contains: 'bonn', mode: 'insensitive' } } },
          ],
        },
      });
    });

    it('english_only means has English and does not have German', async () => {
      await service.findAll(query({ language: 'english_only' }));

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            delistedAt: null,
            teachingLanguages: { has: 'English' },
            NOT: { teachingLanguages: { has: 'German' } },
          },
        }),
      );
    });

    it('german_only and both build their own conditions', async () => {
      await service.findAll(query({ language: 'german_only' }));
      expect(prisma.program.count).toHaveBeenLastCalledWith({
        where: {
          delistedAt: null,
          teachingLanguages: { has: 'German' },
          NOT: { teachingLanguages: { has: 'English' } },
        },
      });

      await service.findAll(query({ language: 'both' }));
      expect(prisma.program.count).toHaveBeenLastCalledWith({
        where: {
          delistedAt: null,
          teachingLanguages: { hasEvery: ['English', 'German'] },
        },
      });
    });

    it('several intakes mean "any of them", combined with other filters by AND', async () => {
      await service.findAll(
        query({ language: 'both', intake: ['winter', 'summer'] }),
      );

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            delistedAt: null,
            teachingLanguages: { hasEvery: ['English', 'German'] },
            startTerms: { hasSome: ['winter', 'summer'] },
          },
        }),
      );
    });

    it('uses the same conditions for the count and for the page', async () => {
      await service.findAll(query({ intake: ['winter'] }));

      const where = { delistedAt: null, startTerms: { hasSome: ['winter'] } };
      expect(prisma.program.count).toHaveBeenCalledWith({ where });
      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where }),
      );
    });

    it('turns page and limit into skip and take, and a stable order', async () => {
      await service.findAll(query({ page: 3, limit: 2 }));

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 4,
          take: 2,
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
        }),
      );
    });

    it('returns the page with meta and rounds totalPages up', async () => {
      prisma.program.count.mockResolvedValue(5);
      prisma.program.findMany.mockResolvedValue([{ id: 'a' }]);

      const result = await service.findAll(query({ page: 3, limit: 2 }));

      expect(result).toEqual({
        data: [{ id: 'a' }],
        meta: { page: 3, limit: 2, total: 5, totalPages: 3 },
      });
    });

    it('has zero pages when nothing matches', async () => {
      prisma.program.count.mockResolvedValue(0);

      const result = await service.findAll(query({ language: 'german_only' }));

      expect(result.meta.totalPages).toBe(0);
      expect(result.data).toEqual([]);
    });
  });

  describe('findFilters', () => {
    it('counts programs per category, specialty and institution type', async () => {
      prisma.program.findMany.mockResolvedValue([
        {
          category: 'Computer Science',
          specialties: ['Artificial Intelligence', 'Data Science'],
          university: { type: 'university' },
        },
        {
          category: 'Computer Science',
          specialties: ['Artificial Intelligence'],
          university: { type: 'applied_sciences' },
        },
        {
          category: 'Engineering',
          specialties: ['Civil Engineering'],
          university: { type: 'university' },
        },
      ]);

      const result = await service.findFilters();

      expect(result).toEqual({
        categories: [
          {
            value: 'Computer Science',
            count: 2,
            specialties: [
              { value: 'Artificial Intelligence', count: 2 },
              { value: 'Data Science', count: 1 },
            ],
          },
          {
            value: 'Engineering',
            count: 1,
            specialties: [{ value: 'Civil Engineering', count: 1 }],
          },
        ],
        types: [
          { value: 'applied_sciences', count: 1 },
          { value: 'university', count: 2 },
        ],
      });
    });
  });

  describe('findOne', () => {
    it('returns the program when it exists', async () => {
      prisma.program.findUnique.mockResolvedValue({ id: 'abc', name: 'AI' });

      await expect(service.findOne('abc')).resolves.toMatchObject({
        id: 'abc',
        name: 'AI',
        openQuestions: [],
        // Not read from the university site yet: all 17 items "not stated".
        universityDocuments: { readAt: null, admissionsContact: null },
      });
      expect(prisma.program.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'abc' } }),
      );
      // GM-68: a Flash-Lite run is never shown (it missed too much in the pilot).
      const [args] = prisma.extraction.findFirst.mock.calls[0] as [
        { where: { model: unknown } },
      ];
      expect(args.where.model).toEqual({ notIn: ['gemini-3.5-flash-lite'] });
    });

    it('also sends the open questions from extra as a clean list', async () => {
      prisma.program.findUnique.mockResolvedValue({
        id: 'abc',
        extra: { openQuestions: ['Is an essay required?'], other: 1 },
      });

      const program = await service.findOne('abc');

      expect(program.openQuestions).toEqual(['Is an essay required?']);
      expect(program.extra).toEqual({
        openQuestions: ['Is an essay required?'],
        other: 1,
      });
    });

    it('throws NotFoundException when the id does not exist', async () => {
      prisma.program.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
