import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthedRequest, AuthUser } from './auth.guard';

// `me(@CurrentUser() user: AuthUser)` instead of digging in the request. Only use it on a route
// with @UseGuards(AuthGuard): the guard is what puts `user` on the request.
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser =>
    ctx.switchToHttp().getRequest<AuthedRequest>().user,
);
