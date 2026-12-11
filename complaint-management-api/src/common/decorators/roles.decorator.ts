import { SetMetadata } from '@nestjs/common';
import { UserRoles } from '../enums/user-roles.enum.js';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: UserRoles[]) => SetMetadata(ROLES_KEY, roles);
