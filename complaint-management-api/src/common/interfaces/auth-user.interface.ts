import { UserRoles } from '../enums/user-roles.enum.js';

export interface IAuthUser {
  userId: number;
  email: string;
  role: UserRoles;
}
