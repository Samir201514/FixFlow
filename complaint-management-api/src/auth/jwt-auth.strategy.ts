import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../users/users.service.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import type { IJwtPayload } from '../common/interfaces/jwt-payload.interface.js';

@Injectable()
export class JwtAuthStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_SECRET_KEY'),
    });
  }

  async validate(payload: IJwtPayload): Promise<IAuthUser> {
    if (!Number.isInteger(payload.sub) || payload.sub <= 0) {
      throw new UnauthorizedException('Invalid token payload');
    }

    const result = await this.usersService.findById(payload.sub);
    const user = result.data;

    return {
      userId: user.userId,
      email: user.email,
      role: user.role,
    };
  }
}
