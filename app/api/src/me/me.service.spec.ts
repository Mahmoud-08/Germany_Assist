import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import { MAX_SHORTLIST, MeService } from './me.service';

// The 20-program limit can't be reached in the e2e test (the test database has 5 programs), so
// it is checked here with a small fake database.
function serviceWith(overrides: {
  program?: object | null;
  already?: object | null;
  count?: number;
}) {
  const created = jest.fn();
  const prisma = {
    program: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          overrides.program === undefined ? { id: 'p' } : overrides.program,
        ),
    },
    userProfile: { upsert: jest.fn().mockResolvedValue({ id: 'profile-1' }) },
    shortlist: {
      findUnique: jest.fn().mockResolvedValue(overrides.already ?? null),
      count: jest.fn().mockResolvedValue(overrides.count ?? 0),
      create: created,
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  return {
    service: new MeService(prisma as unknown as PrismaService),
    created,
  };
}

describe('MeService.addToShortlist', () => {
  it('adds a program when there is room', async () => {
    const { service, created } = serviceWith({ count: MAX_SHORTLIST - 1 });
    await service.addToShortlist('u1', 'p');
    expect(created).toHaveBeenCalledWith({
      data: { profileId: 'profile-1', programId: 'p' },
    });
  });

  it('refuses the 21st program with 409', async () => {
    const { service, created } = serviceWith({ count: MAX_SHORTLIST });
    await expect(service.addToShortlist('u1', 'p')).rejects.toThrow(
      ConflictException,
    );
    expect(created).not.toHaveBeenCalled();
  });

  it('adding a program that is already in a full list is fine', async () => {
    const { service, created } = serviceWith({
      count: MAX_SHORTLIST,
      already: { programId: 'p' },
    });
    await expect(service.addToShortlist('u1', 'p')).resolves.toBeDefined();
    expect(created).not.toHaveBeenCalled();
  });

  it('404 when the program does not exist, and nothing is created', async () => {
    const { service, created } = serviceWith({ program: null });
    await expect(service.addToShortlist('u1', 'p')).rejects.toThrow(
      NotFoundException,
    );
    expect(created).not.toHaveBeenCalled();
  });
});
