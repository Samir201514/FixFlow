import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { RegisterDto } from './dto/register.dto.js';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../users/users.service.js';
import * as bcrypt from 'bcrypt';
import { LoginDto } from './dto/login.dto.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    return this.usersService.createUser({
      ...dto,
      role: UserRoles.USER,
    });
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmail(dto.email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Your account is deactivated');
    }

    const accessToken = this.jwtService.sign({
      sub: user.userId,
      email: user.email,
    });

    const tokenPayload = this.jwtService.decode(accessToken) as {
      iat: number;
      exp: number;
    } | null;

    if (
      !tokenPayload ||
      typeof tokenPayload.iat !== 'number' ||
      typeof tokenPayload.exp !== 'number'
    ) {
      throw new UnauthorizedException('Unable to generate access token');
    }

    return {
      message: 'Login Successful',
      data: {
        accessToken,
        expiresIn: tokenPayload.exp - tokenPayload.iat,
        user: {
          userId: user.userId,
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
    };
  }

  async profile(id: number) {
    return this.usersService.findById(id);
  }
}
