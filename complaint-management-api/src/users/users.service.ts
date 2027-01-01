import { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { InjectRepository } from '@nestjs/typeorm';
import { User } from './entities/user.entity.js';
import { Brackets, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Department } from '../department/entities/department.entity.js';
import { ComplaintAssignment } from '../complaint-assignments/entities/complaint-assignment.entity.js';
import { FindUserDto } from './dto/find-user.dto.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { paginate } from '../common/pagination/pagination.util.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    private readonly configService: ConfigService,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async createUser(
    createUserDto: CreateUserDto,
    actor?: IAuthUser,
  ): Promise<{
    message: string;
    data: {
      userId: number;
      name: string;
      email: string;
      phone: string | null;
      role: UserRoles;
      createdAt: Date;
    };
  }> {
    createUserDto.email = createUserDto.email.trim().toLowerCase();

    const newUser = await this.userRepo.findOne({
      where: {
        email: createUserDto.email,
      },
      withDeleted: true,
    });

    if (newUser !== null) {
      throw new ConflictException('Email is already registered');
    }

    createUserDto.password = await bcrypt.hash(
      createUserDto.password,
      this.configService.getOrThrow<number>('BCRYPT_ROUNDS'),
    );

    const create = this.userRepo.create({
      name: createUserDto.name,
      email: createUserDto.email,
      password: createUserDto.password,
      phone: createUserDto.phone,
      role: createUserDto.role,
    });
    try {
      const user = await this.userRepo.save(create);
      if (actor?.role === UserRoles.ADMIN) {
        await this.auditService?.recordSafe({
          category: AuditCategory.USER,
          action: 'USER_CREATED',
          actorId: actor.userId,
          actorRole: actor.role,
          targetType: 'User',
          targetId: user.userId,
          metadata: {
            name: user.name,
            role: user.role,
            isActive: user.isActive,
          },
        });
      }
      return {
        message: `User created successfully`,
        data: {
          userId: user.userId,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
        },
      };
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === '23505'
      ) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async findAll(query: FindUserDto): Promise<{
    message: string;
    data: User[];
    meta: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }> {
    const qb = this.userRepo
      .createQueryBuilder('user')
      .select([
        'user.userId',
        'user.name',
        'user.email',
        'user.phone',
        'user.role',
        'user.isActive',
        'user.createdAt',
      ]);

    if (query.role) {
      qb.andWhere('user.role = :role', { role: query.role });
    }

    if (query.isActive !== undefined) {
      qb.andWhere('user.isActive = :isActive', {
        isActive: query.isActive,
      });
    }

    if (query.search) {
      qb.andWhere(
        new Brackets((q) => {
          q.where('user.name ILIKE :search', {
            search: `%${query.search}%`,
          }).orWhere('user.email ILIKE :search', {
            search: `%${query.search}%`,
          });
        }),
      );
    }

    const [users, total] = await qb
      .orderBy('user.createdAt', 'DESC')
      .addOrderBy('user.userId', 'DESC')
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return {
      message: `${total} Users Retrieved Successfully`,
      data: users,
      ...paginate(query.page, query.limit, total),
    };
  }

  async findAuthUserById(userId: number): Promise<User | null> {
    return this.userRepo.findOneBy({ userId });
  }

  async findById(id: number): Promise<{ message: string; data: User }> {
    const user = await this.userRepo.findOneBy({ userId: id });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.isActive) {
      throw new ForbiddenException('User account is inactive');
    }

    return {
      message: `User with ID:${id} Profile Retrieved Successfully.`,
      data: user,
    };
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalizedEmail = email.trim().toLowerCase();

    return this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email: normalizedEmail })
      .getOne();
  }

  async updateUser(
    id: number,
    dto: UpdateUserDto,
    actor: { userId: number; role: UserRoles },
  ): Promise<{ message: string; data: Omit<User, 'password'> }> {
    const user = await this.userRepo.findOne({
      where: { userId: id },
      relations: { staffProfile: true },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (actor.role !== UserRoles.ADMIN && actor.userId !== id) {
      throw new ForbiddenException();
    }

    const changingRoleOrStatus =
      dto.role !== undefined || dto.isActive !== undefined;

    if (actor.role !== UserRoles.ADMIN && changingRoleOrStatus) {
      throw new ForbiddenException('Only an admin can change role or status');
    }

    if (actor.role !== UserRoles.ADMIN && dto.password !== undefined) {
      throw new ForbiddenException(
        'Use /auth/change-password to change your own password',
      );
    }

    if (
      actor.role === UserRoles.ADMIN &&
      actor.userId === id &&
      changingRoleOrStatus
    ) {
      throw new ConflictException('You cannot change your own role or status');
    }

    if (
      dto.role !== undefined &&
      dto.role !== UserRoles.STAFF &&
      user.staffProfile
    ) {
      throw new ConflictException('Remove the staff profile first');
    }

    const oldRole = user.role;
    const oldIsActive = user.isActive;

    const { password, ...userData } = dto;

    Object.assign(user, userData);

    if (password !== undefined) {
      user.password = await bcrypt.hash(
        password,
        this.configService.getOrThrow<number>('BCRYPT_ROUNDS'),
      );
    }

    const updatedUser = await this.userRepo.save(user);

    if (dto.role !== undefined && dto.role !== oldRole) {
      await this.auditService?.recordSafe({
        category: AuditCategory.ADMIN,
        action: 'USER_ROLE_CHANGED',
        actorId: actor.userId,
        actorRole: actor.role,
        targetType: 'User',
        targetId: updatedUser.userId,
        metadata: { oldRole, newRole: updatedUser.role },
      });
    } else if (dto.isActive !== undefined && dto.isActive !== oldIsActive) {
      await this.auditService?.recordSafe({
        category: AuditCategory.ADMIN,
        action: 'USER_STATUS_CHANGED',
        actorId: actor.userId,
        actorRole: actor.role,
        targetType: 'User',
        targetId: updatedUser.userId,
        metadata: { oldIsActive, newIsActive: updatedUser.isActive },
      });
    } else {
      await this.auditService?.recordSafe({
        category: AuditCategory.USER,
        action: 'USER_UPDATED',
        actorId: actor.userId,
        actorRole: actor.role,
        targetType: 'User',
        targetId: updatedUser.userId,
      });
    }

    const { password: _removedPassword, ...withoutPassUser } = updatedUser;

    return {
      message: 'User updated successfully',
      data: withoutPassUser,
    };
  }

  async removeUser(
    id: number,
    actor: { userId: number; role: UserRoles },
  ): Promise<{ message: string; data: null }> {
    const isAdmin = actor.role === UserRoles.ADMIN;
    if (
      !isAdmin &&
      actor.role !== UserRoles.USER &&
      actor.role !== UserRoles.STAFF
    ) {
      throw new ForbiddenException();
    }

    if (!isAdmin && actor.userId !== id) {
      throw new ForbiddenException('You can only delete your own account');
    }

    const user = await this.userRepo.manager.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { userId: id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) {
        throw new NotFoundException('User not found');
      }

      if (isAdmin && actor.userId === id) {
        throw new ConflictException('You cannot delete your own account');
      }

      const assignment = await manager
        .createQueryBuilder(ComplaintAssignment, 'assignment')
        .innerJoin('assignment.staffProfile', 'staffProfile')
        .where('staffProfile.userId = :id', { id })
        .andWhere('assignment.status IN (:...statuses)', {
          statuses: ['ACTIVE', 'ACCEPTED'],
        })
        .getOne();

      if (assignment) {
        throw new ConflictException('The Staff Member has active assignments');
      }

      await manager.update(
        Department,
        { departmentHeadId: user.userId },
        { departmentHeadId: null },
      );
      await manager.update(User, user.userId, { isActive: false });
      await manager.softDelete(User, user.userId);
      return user;
    });

    await this.auditService?.recordSafe({
      category: isAdmin ? AuditCategory.ADMIN : AuditCategory.USER,
      action: 'USER_DELETED',
      actorId: actor.userId,
      actorRole: actor.role,
      targetType: 'User',
      targetId: user.userId,
      metadata: { targetRole: user.role },
    });

    return {
      message: `User with ${id} Deleted successfully`,
      data: null,
    };
  }

  async updateUserStatus(
    id: number,
    dto: UpdateUserDto,
    actor: { userId: number; role: UserRoles },
  ): Promise<{
    message: string;
    data: { userId: number; isActive: boolean };
  }> {
    if (dto.isActive === undefined) {
      throw new BadRequestException('isActive is required');
    }

    const isAdmin = actor.role === UserRoles.ADMIN;
    if (
      !isAdmin &&
      actor.role !== UserRoles.USER &&
      actor.role !== UserRoles.STAFF
    ) {
      throw new ForbiddenException();
    }

    if (!isAdmin && actor.userId !== id) {
      throw new ForbiddenException(
        'You can only change your own account status',
      );
    }

    const user = await this.userRepo.findOne({
      where: { userId: id },
      withDeleted: false,
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('User not found');
    }

    if (user.isActive === dto.isActive) {
      throw new ConflictException(
        `User account is already ${dto.isActive ? 'active' : 'inactive'}`,
      );
    }

    if (isAdmin && actor.userId === id) {
      throw new ConflictException('You cannot change your own account status');
    }

    if (!isAdmin && dto.isActive) {
      throw new ForbiddenException(
        'Use the account reactivation OTP flow to reactivate your account',
      );
    }

    const oldIsActive = user.isActive;
    user.isActive = dto.isActive;

    await this.userRepo.save(user);

    await this.auditService?.recordSafe({
      category: isAdmin ? AuditCategory.ADMIN : AuditCategory.USER,
      action: 'USER_STATUS_CHANGED',
      actorId: actor.userId,
      actorRole: actor.role,
      targetType: 'User',
      targetId: user.userId,
      metadata: { oldIsActive, newIsActive: user.isActive },
    });

    return {
      message: `User account ${dto.isActive ? 'activated' : 'deactivated'} successfully`,
      data: {
        userId: user.userId,
        isActive: user.isActive,
      },
    };
  }
}
