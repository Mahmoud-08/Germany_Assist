import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { ProfileBody } from '../profile/dto/profile.body';
import {
  profileToData,
  rowToProfile,
  type ProfileData,
  type StoredProfile,
} from './profile.mapper';

// GM-42: the signed-in user's own data. Every method takes the user id that the AuthGuard read
// from the verified token, and every query filters on it. The id never comes from the request
// body or the URL, so there is no way to ask for somebody else's profile or checklist.

// Same limit as POST /checklist (build-checklist.body.ts): a checklist is built from at most 20.
export const MAX_SHORTLIST = 20;

// The JSON columns hold plain objects; Prisma wants its own JSON type for them.
const toDb = (data: ProfileData): Prisma.UserProfileUncheckedCreateInput => ({
  ...data,
  certificates: data.certificates as unknown as Prisma.InputJsonObject,
  preferences: data.preferences,
});

@Injectable()
export class MeService {
  constructor(private readonly prisma: PrismaService) {}

  // No profile row yet (a new account) is a normal answer: an empty profile, nothing created.
  async getProfile(userId: string): Promise<StoredProfile> {
    const row = await this.prisma.userProfile.findUnique({ where: { userId } });
    return row ? rowToProfile(row) : {};
  }

  // Replaces the whole profile with what was sent (the body was validated by ProfileBody, the
  // same rules as POST /profile/validate). Upsert: the first save creates the row.
  async saveProfile(userId: string, body: ProfileBody): Promise<StoredProfile> {
    const data = toDb(profileToData(body));
    const row = await this.prisma.userProfile.upsert({
      where: { userId },
      create: { ...data, userId },
      update: data,
    });
    return rowToProfile(row);
  }

  // Clears the answers. The checklist is separate and stays.
  async clearProfile(userId: string): Promise<void> {
    await this.prisma.userProfile.updateMany({
      where: { userId },
      data: toDb(profileToData({})),
    });
  }

  async getShortlist(userId: string): Promise<{ programIds: string[] }> {
    const rows = await this.prisma.shortlist.findMany({
      where: { profile: { userId } },
      orderBy: { createdAt: 'asc' },
      select: { programId: true },
    });
    return { programIds: rows.map((r) => r.programId) };
  }

  // Adding a program that is already there is fine and changes nothing (the button can be
  // pressed twice, or from two devices).
  async addToShortlist(userId: string, programId: string) {
    const program = await this.prisma.program.findUnique({
      where: { id: programId },
      select: { id: true },
    });
    if (!program) throw new NotFoundException('Program not found');

    // The checklist belongs to the profile row, so a user who has not saved a profile yet gets
    // an empty one here.
    const profile = await this.prisma.userProfile.upsert({
      where: { userId },
      create: { userId },
      update: {},
      select: { id: true },
    });
    const key = { profileId_programId: { profileId: profile.id, programId } };
    const already = await this.prisma.shortlist.findUnique({ where: key });
    if (!already) {
      const count = await this.prisma.shortlist.count({
        where: { profileId: profile.id },
      });
      if (count >= MAX_SHORTLIST) {
        throw new ConflictException(
          `Your checklist is full (${MAX_SHORTLIST} programs)`,
        );
      }
      await this.prisma.shortlist.create({
        data: { profileId: profile.id, programId },
      });
    }
    return this.getShortlist(userId);
  }

  // deleteMany: removing something that is not there is fine too.
  async removeFromShortlist(userId: string, programId: string) {
    await this.prisma.shortlist.deleteMany({
      where: { programId, profile: { userId } },
    });
    return this.getShortlist(userId);
  }

  async clearShortlist(userId: string) {
    await this.prisma.shortlist.deleteMany({ where: { profile: { userId } } });
    return { programIds: [] };
  }

  // GM-43: which checklist steps the user has ticked. The wire uses the step's `key` (the web
  // already has it); the table uses the step's id. Progress belongs to the account and the step,
  // not to a program: a step two programs need is ticked once.
  async getProgress(userId: string): Promise<{ stepKeys: string[] }> {
    const rows = await this.prisma.progress.findMany({
      where: { profile: { userId } },
      orderBy: { completedAt: 'asc' },
      select: { step: { select: { key: true } } },
    });
    return { stepKeys: rows.map((r) => r.step.key) };
  }

  // Ticking a step that is already ticked is fine and changes nothing (two tabs, a double click).
  async markStepDone(userId: string, stepKey: string) {
    const step = await this.prisma.step.findUnique({
      where: { key: stepKey },
      select: { id: true, details: true },
    });
    if (!step) throw new NotFoundException('Step not found');

    // Alternatives (content `choose_one`, stored as details.chooseOne): only one of them applies
    // to a student, so a second tick is refused. The web disables the box; this is the real rule.
    const group = (step.details as { chooseOne?: string } | null)?.chooseOne;
    if (group) {
      const other = await this.prisma.progress.findFirst({
        where: {
          profile: { userId },
          step: {
            id: { not: step.id },
            details: { path: ['chooseOne'], equals: group },
          },
        },
        select: { step: { select: { title: true } } },
      });
      if (other) {
        throw new ConflictException(
          `You already ticked "${other.step.title}". Only one of these applies to you: untick it first.`,
        );
      }
    }

    // Progress hangs off the profile row, so a user who has not saved a profile yet gets an
    // empty one here (same as the checklist).
    const profile = await this.prisma.userProfile.upsert({
      where: { userId },
      create: { userId },
      update: {},
      select: { id: true },
    });
    await this.prisma.progress.upsert({
      where: { profileId_stepId: { profileId: profile.id, stepId: step.id } },
      create: { profileId: profile.id, stepId: step.id },
      update: {}, // keep the first completed_at
    });
    return this.getProgress(userId);
  }

  // deleteMany: un-ticking something that is not ticked is fine too.
  async unmarkStep(userId: string, stepKey: string) {
    await this.prisma.progress.deleteMany({
      where: { step: { key: stepKey }, profile: { userId } },
    });
    return this.getProgress(userId);
  }

  async clearProgress(userId: string) {
    await this.prisma.progress.deleteMany({ where: { profile: { userId } } });
    return { stepKeys: [] };
  }
}
