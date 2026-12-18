import { UsersService } from '../../../users/users.service';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { Request } from 'express';
type Claims = {
  sub: string;
  aud?: string;
  deploymentId?: string;
  action?: string;
};
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private users: UsersService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env.JWT_SECRET!,
      algorithms: ['HS256'],
      passReqToCallback: true,
    });
  }
  async validate(req: Request, claims: Claims) {
    if (typeof claims.sub !== 'string') throw new UnauthorizedException();
    if (claims.aud !== undefined) {
      const path = '/logs/deployment/' + claims.deploymentId;
      const allowed =
        (claims.action === 'upload' &&
          req.method === 'POST' &&
          req.path === path) ||
        (claims.action === 'download' &&
          req.method === 'GET' &&
          req.path === path + '/download');
      if (claims.aud !== 'log-transfer' || !allowed)
        throw new UnauthorizedException();
    }
    const user = await this.users.findOne(claims.sub);
    if (!user) throw new UnauthorizedException();
    return { userId: user.id, email: user.email };
  }
}
