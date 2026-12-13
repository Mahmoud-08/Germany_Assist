import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { RolesGuard } from './roles.guard';

// The guard with a fake database and a fake route: no Nest app, no real database.
function setup(opts: {
  required?: Role[];
  dbRole?: Role | null;
  user?: boolean;
}) {
  const findUnique = jest
    .fn()
    .mockResolvedValue(opts.dbRole ? { role: opts.dbRole } : null);
  const prisma = { user: { findUnique } } as unknown as PrismaService;
  const reflector = {
    getAllAndOverride: jest.fn().mockReturnValue(opts.required),
  } as unknown as Reflector;
  const context = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({
      getRequest: () => ({
        user: opts.user === false ? undefined : { id: 'u1' },
      }),
    }),
  } as unknown as ExecutionContext;
  return { guard: new RolesGuard(reflector, prisma), context, findUnique };
}

describe('RolesGuard (GM-57)', () => {
  it('lets everyone through a route with no @Roles, without a database read', async () => {
    const { guard, context, findUnique } = setup({ required: undefined });
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('lets a user with an allowed role through', async () => {
    const { guard, context } = setup({
      required: ['reviewer', 'admin'],
      dbRole: 'reviewer',
    });
    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('refuses a plain user on an admin route (403)', async () => {
    const { guard, context } = setup({ required: ['admin'], dbRole: 'user' });
    await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('refuses when the account no longer exists, or there is no logged-in user', async () => {
    const gone = setup({ required: ['admin'], dbRole: null });
    await expect(gone.guard.canActivate(gone.context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    const anon = setup({ required: ['admin'], user: false });
    await expect(anon.guard.canActivate(anon.context)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
