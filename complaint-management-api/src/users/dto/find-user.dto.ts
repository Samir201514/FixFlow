import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { UserRoles } from '../../common/enums/user-roles.enum.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';

export class FindUserDto extends PaginationQueryDto {
  @IsEnum(UserRoles)
  @IsOptional()
  role?: UserRoles;

  @IsBoolean()
  @Transform(({ value }) => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsOptional()
  isActive?: boolean;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;
}
