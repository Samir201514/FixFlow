import { SetMetadata } from '@nestjs/common';
import { UserRoles } from '../enums/user-roles.enum.js';
import { ROLES_KEY } from '../constants/auth.constants.js';

export { ROLES_KEY };

export const Roles = (...roles: UserRoles[]) => SetMetadata(ROLES_KEY, roles);
