import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { DepartmentsService } from './department.service.js';
import { Department } from './entities/department.entity.js';
import { CreateDepartmentDto } from './dto/create-department.dto.js';
import { UpdateDepartmentDto } from './dto/update-department.dto.js';
import { DepartmentQueryDto } from './dto/department-query.dto.js';
import { AuditEntity } from '../common/decorators/audit-entity.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';

@ApiTags('Departments')
@ApiBearerAuth()
@AuditEntity(Department)
@Roles(UserRoles.ADMIN)
@Controller('departments')
export class DepartmentsController {
  constructor(private departmentsService: DepartmentsService) {}

  @Post()
  create(@Body() dto: CreateDepartmentDto) {
    return this.departmentsService.create(dto);
  }

  @Get()
  findAll(@Query() query: DepartmentQueryDto, @CurrentUser() actor: IAuthUser) {
    return this.departmentsService.findAll(query, actor);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: IAuthUser,
  ) {
    return this.departmentsService.findOne(id, actor);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDepartmentDto,
  ) {
    return this.departmentsService.update(id, dto);
  }
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.departmentsService.remove(id);
  }
}
