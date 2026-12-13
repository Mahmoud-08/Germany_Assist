import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma/prisma.service';
import type { Role } from '../generated/prisma/client';
import type { AuthedRequest } from './auth.guard';
import { ROLES_KEY } from './roles.decorator';

// GM-57. Runs AFTER AuthGuard (it needs req.user). The role is read from the database on every
// request, not copied into the token: take a role away and it stops working at once, instead of
// living on for the 15 minutes the token is valid. One small query by primary key.
// A route with no @Roles() is allowed (the guard has nothing to check); a route that names roles
// is closed to everyone else, including when the account is gone.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed = this.reflector.getAllAndOverride<Role[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!allowed || allowed.length === 0) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const user = req.user
      ? await this.prisma.user.findUnique({
          where: { id: req.user.id },
          select: { role: true },
        })
      : null;
    if (!user || !allowed.includes(user.role)) {
      throw new ForbiddenException('You are not allowed to do this');
    }
    return true;
  }
}
