import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { ACCESS_AUDIENCE } from './auth.service';

// Who is calling, once the guard let the request through.
export interface AuthUser {
  id: string;
}
export type AuthedRequest = Request & { user: AuthUser };

// Put @UseGuards(AuthGuard) on a route to require a login (GM-41). Runs before the controller:
// no valid access token, no controller call, the client gets a 401.
// verifyAsync checks the signature (made with our secret), the expiry (15 minutes) and the
// audience ("access", so a Google signup ticket is refused). No database read: that is the point
// of a JWT, and the reason it must be short-lived.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const [type, token] = req.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) {
      throw new UnauthorizedException('Not logged in');
    }
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, {
        audience: ACCESS_AUDIENCE,
      });
      req.user = { id: payload.sub };
      return true;
    } catch {
      // Expired, forged, or the wrong kind of token. The web app refreshes and tries once more.
      throw new UnauthorizedException('Not logged in');
    }
  }
}
