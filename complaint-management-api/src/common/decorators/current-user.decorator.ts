import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { IAuthUser } from '../interfaces/auth-user.interface.js';

export const CurrentUser = createParamDecorator(
  <K extends keyof IAuthUser>(
    data: K | undefined,
    ctx: ExecutionContext,
  ): IAuthUser | IAuthUser[K] | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: IAuthUser }>();

    if (data) {
      return request.user?.[data];
    }

    return request.user;
  },
);
