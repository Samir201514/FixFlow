import { Reflector } from '@nestjs/core';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserRoles } from '../enums/user-roles.enum.js';
import { IS_PUBLIC_KEY, ROLES_KEY } from '../constants/auth.constants.js';
import type { IAuthUser } from '../interfaces/auth-user.interface.js';

const VALID_USER_ROLES = new Set<string>(Object.values(UserRoles));

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const requiredRoles = this.reflector.getAllAndOverride<UserRoles[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: IAuthUser }>();

    if (
      !request.user ||
      !VALID_USER_ROLES.has(request.user.role) ||
      !requiredRoles.includes(request.user.role)
    ) {
      throw new ForbiddenException(
        'You do not have permission to perform this action',
      );
    }

    return true;
  }
}
