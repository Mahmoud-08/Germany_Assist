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

    const moduleRef = await Test.createTestingModule({
      providers: [
        ProgramsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = moduleRef.get(ProgramsService);
  });

  describe('findAll', () => {
    it('adds no conditions when no filter is sent', async () => {
      await service.findAll(query());

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: {}, skip: 0, take: 20 }),
      );
      expect(prisma.program.count).toHaveBeenCalledWith({ where: {} });
    });

    it('filters field by area of study, ignoring case', async () => {
      await service.findAll(query({ field: 'computer science' }));

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            areaOfStudy: { equals: 'computer science', mode: 'insensitive' },
          },
        }),
      );
    });

    it('english_only means has English and does not have German', async () => {
      await service.findAll(query({ language: 'english_only' }));

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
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
          teachingLanguages: { has: 'German' },
          NOT: { teachingLanguages: { has: 'English' } },
        },
      });

      await service.findAll(query({ language: 'both' }));
      expect(prisma.program.count).toHaveBeenLastCalledWith({
        where: { teachingLanguages: { hasEvery: ['English', 'German'] } },
      });
    });

    it('several intakes mean "any of them", combined with other filters by AND', async () => {
      await service.findAll(
        query({ language: 'both', intake: ['winter', 'summer'] }),
      );

      expect(prisma.program.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            teachingLanguages: { hasEvery: ['English', 'German'] },
            startTerms: { hasSome: ['winter', 'summer'] },
          },
        }),
      );
    });

    it('uses the same conditions for the count and for the page', async () => {
      await service.findAll(query({ intake: ['winter'] }));

      const where = { startTerms: { hasSome: ['winter'] } };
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

  describe('findOne', () => {
    it('returns the program when it exists', async () => {
      prisma.program.findUnique.mockResolvedValue({ id: 'abc', name: 'AI' });

      await expect(service.findOne('abc')).resolves.toEqual({
        id: 'abc',
        name: 'AI',
      });
      expect(prisma.program.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'abc' } }),
      );
    });

    it('throws NotFoundException when the id does not exist', async () => {
      prisma.program.findUnique.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
