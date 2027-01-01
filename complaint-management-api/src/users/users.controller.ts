import {
  Controller,
  Post,
  Body,
  Patch,
  Delete,
  Param,
  ParseIntPipe,
  Get,
  Query,
} from '@nestjs/common';
import { UsersService } from './users.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { FindUserDto } from './dto/find-user.dto.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';

@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @Roles(UserRoles.ADMIN)
  @ApiOperation({ summary: 'Create a STAFF or ADMIN account' })
  @ApiResponse({ status: 201, description: 'User created successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Admin access required' })
  @ApiResponse({ status: 409, description: 'Email already registered' })
  createUser(
    @Body() createUserDto: CreateUserDto,
    @CurrentUser() actor: IAuthUser,
  ) {
    return this.usersService.createUser(createUserDto, actor);
  }

  @Get('filter')
  @Roles(UserRoles.ADMIN)
  @ApiOperation({
    summary: 'Retrieve all users',
    description:
      'Retrieve a paginated list of users. Supports filtering by role, active status, and searching by name or email.',
  })
  @ApiBearerAuth()
  @ApiQuery({ name: 'role', enum: UserRoles, required: false })
  @ApiQuery({ name: 'isActive', type: Boolean, required: false })
  @ApiQuery({ name: 'search', type: String, required: false })
  @ApiQuery({ name: 'page', type: Number, required: false, example: 1 })
  @ApiQuery({ name: 'limit', type: Number, required: false, example: 10 })
  @ApiResponse({
    status: 200,
    description: 'Users retrieved successfully',
  })
  @ApiResponse({
    status: 401,
    description: 'Unauthorized - Missing or invalid JWT token',
  })
  @ApiResponse({
    status: 403,
    description: 'Forbidden - Admin access required',
  })
  findAll(@Query() query: FindUserDto) {
    return this.usersService.findAll(query);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a user' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiResponse({ status: 200, description: 'User updated successfully' })
  @ApiResponse({
    status: 403,
    description: 'You are not allowed to update this user',
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  @ApiResponse({
    status: 409,
    description: 'Cannot change your own role or status',
  })
  updateUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: { userId: number; role: UserRoles },
  ) {
    return this.usersService.updateUser(id, dto, actor);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft-delete an account according to role rules' })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiResponse({ status: 200, description: 'User deleted successfully' })
  @ApiResponse({ status: 400, description: 'Invalid user ID' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({
    status: 403,
    description: 'USER/STAFF may only delete their own account',
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  @ApiResponse({
    status: 409,
    description:
      'ADMIN cannot delete their own account; staff with ACTIVE or ACCEPTED assignments cannot be deleted',
  })
  removeUser(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: { userId: number; role: UserRoles },
  ) {
    return this.usersService.removeUser(id, actor);
  }

  @Patch(':id/status')
    @ApiOperation({
      summary: 'Deactivate an account or change another account status as ADMIN',
    })
  @ApiParam({ name: 'id', type: Number, example: 1 })
  @ApiResponse({
    status: 200,
    description: 'Account status updated successfully',
  })
  @ApiResponse({
    status: 403,
    description:
      'USER/STAFF may only deactivate their own account; self-reactivation requires email OTP',
  })
  @ApiResponse({ status: 404, description: 'User not found' })
  @ApiResponse({
    status: 409,
    description:
      'Account already has the requested status or an administrator attempted to change their own status',
  })
  updateUserStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: { userId: number; role: UserRoles },
  ) {
    return this.usersService.updateUserStatus(id, dto, actor);
  }
}
