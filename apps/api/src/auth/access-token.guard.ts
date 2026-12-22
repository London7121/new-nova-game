import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { AuthFailureReason } from '@afterworld/shared';

import { IS_PUBLIC, type AuthenticatedRequest } from './auth-context.js';
import { assertActive } from './auth.service.js';
import { SessionService, unauthenticated } from './session.service.js';
import { TokenService } from './token.service.js';

/**
 * Global guard: every route needs `Authorization: Bearer <access token>` unless
 * it is marked `@Public()`. The session is checked on each request, so logout
 * and bans take effect immediately rather than when the token expires.
 */
@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const header = request.headers.authorization;
    const match = header ? /^Bearer ([A-Za-z0-9._-]+)$/.exec(header) : null;
    if (!match?.[1])
      throw unauthenticated(AuthFailureReason.TOKEN_MISSING, 'Access token required');

    const auth = await this.tokens.verify(match[1]);
    if (!auth) throw unauthenticated(AuthFailureReason.TOKEN_INVALID, 'Access token is invalid');

    const session = await this.sessions.findActive(auth.sessionId);
    if (!session || session.userId !== auth.userId) {
      throw unauthenticated(AuthFailureReason.SESSION_REVOKED, 'Session has ended');
    }
    assertActive(session.userStatus);

    request.auth = auth;
    return true;
  }
}
