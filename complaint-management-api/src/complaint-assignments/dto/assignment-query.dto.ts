import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, Min } from 'class-validator';
import { AssignmentStatus } from '../enums/assignment-status.enum.js';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto.js';

export class AssignmentQueryDto extends PaginationQueryDto {
    @ApiPropertyOptional({ enum: AssignmentStatus })
    @IsOptional()
    @IsEnum(AssignmentStatus)
    status?: AssignmentStatus;
    @ApiPropertyOptional({ example: 2 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    staffProfileId?: number;
    @ApiPropertyOptional({ example: 101 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    complaintId?: number;
}
