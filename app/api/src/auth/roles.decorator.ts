import { SetMetadata } from '@nestjs/common';
import type { Role } from '../generated/prisma/client';

export const ROLES_KEY = 'roles';

// GM-57. Mark a route with the roles allowed to call it: @Roles('admin') or @Roles('reviewer',
// 'admin'). Only does something together with RolesGuard (after AuthGuard):
//   @UseGuards(AuthGuard, RolesGuard)
// No route uses it yet; the review tools (GM-34, GM-36) will.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
