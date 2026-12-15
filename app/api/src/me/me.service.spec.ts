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

// GM-43: ticking checklist steps. The e2e test covers the real database; this checks the rules
// that must never slip, with a small fake one.
function progressServiceWith(overrides: {
  step?: object | null;
  sibling?: object | null;
}) {
  const upsert = jest.fn().mockResolvedValue({});
  const profileUpsert = jest.fn().mockResolvedValue({ id: 'profile-1' });
  const deleteMany = jest.fn().mockResolvedValue({ count: 1 });
  const findMany = jest
    .fn()
    .mockResolvedValue([{ step: { key: 'a1_anabin_university' } }]);
  const prisma = {
    step: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          overrides.step === undefined ? { id: 'step-1' } : overrides.step,
        ),
    },
    userProfile: { upsert: profileUpsert },
    progress: {
      upsert,
      deleteMany,
      findMany,
      findFirst: jest.fn().mockResolvedValue(overrides.sibling ?? null),
    },
  };
  return {
    service: new MeService(prisma as unknown as PrismaService),
    upsert,
    profileUpsert,
    deleteMany,
    findMany,
  };
}

describe('MeService progress', () => {
  it('refuses to tick a step when its alternative is already ticked (409)', async () => {
    const { service, upsert } = progressServiceWith({
      step: { id: 'step-2', details: { chooseOne: 'university_stamp' } },
      sibling: { step: { title: 'University registrar stamp' } },
    });
    await expect(service.markStepDone('u1', 'b')).rejects.toThrow(
      ConflictException,
    );
    expect(upsert).not.toHaveBeenCalled();
  });

  it('ticks a step of a choice group when the alternative is not ticked', async () => {
    const { service, upsert } = progressServiceWith({
      step: { id: 'step-2', details: { chooseOne: 'university_stamp' } },
    });
    await service.markStepDone('u1', 'b');
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('ticks a step for the profile of this user', async () => {
    const { service, upsert, profileUpsert } = progressServiceWith({});
    await expect(
      service.markStepDone('u1', 'a1_anabin_university'),
    ).resolves.toEqual({ stepKeys: ['a1_anabin_university'] });
    // a user with no profile row yet gets an empty one
    expect(profileUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1' } }),
    );
    expect(upsert).toHaveBeenCalledWith({
      where: { profileId_stepId: { profileId: 'profile-1', stepId: 'step-1' } },
      create: { profileId: 'profile-1', stepId: 'step-1' },
      update: {}, // already ticked: keeps the first time
    });
  });

  it('404 for a step that does not exist, and nothing is written', async () => {
    const { service, upsert, profileUpsert } = progressServiceWith({
      step: null,
    });
    await expect(service.markStepDone('u1', 'nope')).rejects.toThrow(
      NotFoundException,
    );
    expect(upsert).not.toHaveBeenCalled();
    expect(profileUpsert).not.toHaveBeenCalled();
  });

  it("reads and removes only this user's progress", async () => {
    const { service, deleteMany, findMany } = progressServiceWith({});
    await service.getProgress('u1');
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { profile: { userId: 'u1' } } }),
    );
    await service.unmarkStep('u1', 'a1_anabin_university');
    expect(deleteMany).toHaveBeenCalledWith({
      where: {
        step: { key: 'a1_anabin_university' },
        profile: { userId: 'u1' },
      },
    });
    await service.clearProgress('u1');
    expect(deleteMany).toHaveBeenLastCalledWith({
      where: { profile: { userId: 'u1' } },
    });
  });
});
