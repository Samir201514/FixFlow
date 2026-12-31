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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditEntity } from '../common/decorators/audit-entity.decorator.js';
import { CreateTagDto } from './dto/create-tag.dto.js';
import { TagQueryDto } from './dto/tag-query.dto.js';
import { UpdateTagDto } from './dto/update-tag.dto.js';
import { Tag } from './entities/tag.entity.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { TagsService } from './tag.service.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';

@ApiTags('Tags')
@ApiBearerAuth()
@AuditEntity(Tag)
@Controller('tags')
export class TagsController {
  constructor(private readonly tagsService: TagsService) {}

  @Post()
  @Roles(UserRoles.ADMIN)
  @ApiOperation({ summary: 'Create a tag' })
  create(@Body() dto: CreateTagDto, @CurrentUser() actor: IAuthUser) {
    return this.tagsService.create(dto, actor);
  }

  @Get()
  @ApiOperation({ summary: 'List tags' })
  findAll(@Query() query: TagQueryDto) {
    return this.tagsService.findAll(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one tag' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.tagsService.findOne(id);
  }

  @Patch(':id')
  @Roles(UserRoles.ADMIN)
  @ApiOperation({ summary: 'Rename / update a tag' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTagDto,
    @CurrentUser() actor: IAuthUser,
  ) {
    return this.tagsService.update(id, dto, actor);
  }

  @Delete(':id')
  @Roles(UserRoles.ADMIN)
  @ApiOperation({ summary: 'Delete a tag together with its complaint links' })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: IAuthUser,
  ) {
    return this.tagsService.remove(id, actor);
  }
}
