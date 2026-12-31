import { UserRoles } from './../common/enums/user-roles.enum.js';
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
import { CategoriesService } from './categories.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import { CategoryQueryDto } from './dto/category-query.dto.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import { AuditEntity } from '../common/decorators/audit-entity.decorator.js';
import { Category } from './entities/category.entity.js';

@ApiTags('Categories')
@ApiBearerAuth()
@AuditEntity(Category)
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Post()
  @Roles(UserRoles.ADMIN)
  create(@Body() dto: CreateCategoryDto, @CurrentUser() actor: IAuthUser) {
    return this.categoriesService.create(dto, actor);
  }

  @Get()
  findAll(@Query() query: CategoryQueryDto, @CurrentUser() actor: IAuthUser) {
    return this.categoriesService.findAll(query, actor);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: IAuthUser,
  ) {
    return this.categoriesService.findOne(id, actor);
  }

  @Patch(':id')
  @Roles(UserRoles.ADMIN)
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCategoryDto,
    @CurrentUser() actor: IAuthUser,
  ) {
    return this.categoriesService.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles(UserRoles.ADMIN)
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: IAuthUser,
  ) {
    return this.categoriesService.remove(id, actor);
  }
}
