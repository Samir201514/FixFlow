import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import { ComplaintAssignment } from '../complaint-assignments/entities/complaint-assignment.entity.js';
import { Department } from '../department/entities/department.entity.js';
import { User } from './entities/user.entity.js';
import { UsersService } from './users.service.js';

describe('UsersService (security & audit)', () => {
  let service: UsersService;
  let userRepo: {
    findOne: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
    softDelete: ReturnType<typeof vi.fn>;
  };
  let departmentRepo: { update: ReturnType<typeof vi.fn> };
  let assignmentRepo: { createQueryBuilder: ReturnType<typeof vi.fn> };
  let assignmentLookup: ReturnType<typeof vi.fn>;
  let auditService: { recordSafe: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    userRepo = {
      findOne: vi.fn(),
      create: vi.fn((u) => u),
      save: vi.fn((u) => Promise.resolve(u)),
      update: vi.fn().mockResolvedValue({ affected: 1 }),
      softDelete: vi.fn().mockResolvedValue({ affected: 1 }),
    };
    departmentRepo = { update: vi.fn().mockResolvedValue({ affected: 0 }) };
    assignmentLookup = vi.fn().mockResolvedValue(null);
    assignmentRepo = {
      createQueryBuilder: vi.fn().mockReturnValue({
        innerJoin: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getOne: assignmentLookup,
      }),
    };
    auditService = { recordSafe: vi.fn().mockResolvedValue(undefined) };

    const configService = {
      getOrThrow: vi.fn().mockReturnValue(10),
    } as unknown as ConfigService;

    service = new UsersService(
      userRepo as unknown as Repository<User>,
      departmentRepo as unknown as Repository<Department>,
      assignmentRepo as unknown as Repository<ComplaintAssignment>,
      configService,
      auditService as never,
    );
  });

  it('prevents non-admin from changing password via updateUser', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: true,
    });

    await expect(
      service.updateUser(
        5,
        { password: 'NewPassword1!' },
        { userId: 5, role: UserRoles.USER },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('prevents non-admin from updating another user', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: true,
    });

    await expect(
      service.updateUser(
        5,
        { name: 'Hacker' },
        { userId: 6, role: UserRoles.USER },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('records USER_ROLE_CHANGED audit event when admin changes a user role', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      name: 'Jane',
      role: UserRoles.USER,
      isActive: true,
      staffProfile: null,
    });

    await service.updateUser(
      5,
      { role: UserRoles.STAFF },
      { userId: 1, role: UserRoles.ADMIN },
    );

    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        category: AuditCategory.ADMIN,
        action: 'USER_ROLE_CHANGED',
        actorId: 1,
        targetId: 5,
        metadata: { oldRole: UserRoles.USER, newRole: UserRoles.STAFF },
      }),
    );
  });

  it('records USER_CREATED only for an administrator-created account', async () => {
    userRepo.findOne.mockResolvedValue(null);
    userRepo.save.mockImplementation((user) =>
      Promise.resolve({
        ...user,
        userId: 12,
        isActive: true,
        createdAt: new Date('2026-12-31T00:00:00.000Z'),
      }),
    );

    await service.createUser(
      {
        name: 'New Staff',
        email: 'staff@example.test',
        password: 'StrongP@ss1',
        phone: '+8801700000000',
        role: UserRoles.STAFF,
      },
      { userId: 1, role: UserRoles.ADMIN, email: 'admin@example.test' },
    );

    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        category: AuditCategory.USER,
        action: 'USER_CREATED',
        actorId: 1,
        actorRole: UserRoles.ADMIN,
        targetType: 'User',
        targetId: 12,
        metadata: {
          name: 'New Staff',
          role: UserRoles.STAFF,
          isActive: true,
        },
      }),
    );
  });

  it('does not record USER_CREATED for public registration without an actor', async () => {
    userRepo.findOne.mockResolvedValue(null);
    userRepo.save.mockImplementation((user) =>
      Promise.resolve({
        ...user,
        userId: 13,
        isActive: true,
        createdAt: new Date('2026-12-31T00:00:00.000Z'),
      }),
    );

    await service.createUser({
      name: 'Public User',
      email: 'public@example.test',
      password: 'StrongP@ss1',
      role: UserRoles.USER,
    });

    expect(auditService.recordSafe).not.toHaveBeenCalledWith(
      expect.objectContaining({ action: 'USER_CREATED' }),
    );
  });

  it('allows a USER to soft-delete their own account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: true,
    });

    await service.removeUser(5, { userId: 5, role: UserRoles.USER });

    expect(userRepo.update).toHaveBeenCalledWith(5, { isActive: false });
    expect(userRepo.softDelete).toHaveBeenCalledWith(5);
    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_DELETED',
        actorId: 5,
        actorRole: UserRoles.USER,
        targetId: 5,
      }),
    );
  });

  it('allows STAFF to soft-delete their own account without active assignments', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.STAFF,
      isActive: true,
    });

    await service.removeUser(5, { userId: 5, role: UserRoles.STAFF });

    expect(userRepo.softDelete).toHaveBeenCalledWith(5);
  });

  it.each([UserRoles.USER, UserRoles.STAFF])(
    'prevents %s from deleting another account',
    async (role) => {
      await expect(
        service.removeUser(5, { userId: 6, role }),
      ).rejects.toThrow(ForbiddenException);
      expect(userRepo.findOne).not.toHaveBeenCalled();
    },
  );

  it('allows ADMIN to soft-delete another account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: true,
    });

    await service.removeUser(5, { userId: 1, role: UserRoles.ADMIN });

    expect(userRepo.update).toHaveBeenCalledWith(5, { isActive: false });
    expect(userRepo.softDelete).toHaveBeenCalledWith(5);
    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_DELETED',
        actorId: 1,
        actorRole: UserRoles.ADMIN,
        targetId: 5,
      }),
    );
  });

  it('prevents ADMIN from deleting their own account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 1,
      role: UserRoles.ADMIN,
    });

    await expect(
      service.removeUser(1, { userId: 1, role: UserRoles.ADMIN }),
    ).rejects.toThrow(ConflictException);
  });

  it.each(['ACTIVE', 'ACCEPTED'])(
    'prevents deleting a staff member with a %s assignment',
    async (status) => {
      userRepo.findOne.mockResolvedValue({
        userId: 5,
        role: UserRoles.STAFF,
        isActive: true,
      });
      assignmentLookup.mockResolvedValue({ status });

      await expect(
        service.removeUser(5, { userId: 5, role: UserRoles.STAFF }),
      ).rejects.toThrow(ConflictException);
      expect(userRepo.softDelete).not.toHaveBeenCalled();
    },
  );

  it('does not allow ADMIN to bypass the active-assignment deletion restriction', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.STAFF,
      isActive: true,
    });
    assignmentLookup.mockResolvedValue({ status: 'ACTIVE' });

    await expect(
      service.removeUser(5, { userId: 1, role: UserRoles.ADMIN }),
    ).rejects.toThrow(ConflictException);
    expect(userRepo.softDelete).not.toHaveBeenCalled();
  });

  it('returns 404 when deleting a nonexistent user', async () => {
    userRepo.findOne.mockResolvedValue(null);

    await expect(
      service.removeUser(5, { userId: 1, role: UserRoles.ADMIN }),
    ).rejects.toThrow(NotFoundException);
  });

  it('clears department-head references before soft-deleting an account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: true,
    });

    await service.removeUser(5, { userId: 1, role: UserRoles.ADMIN });

    expect(departmentRepo.update).toHaveBeenCalledWith(
      { departmentHeadId: 5 },
      { departmentHeadId: null },
    );
    expect(userRepo.update.mock.invocationCallOrder[0]).toBeLessThan(
      userRepo.softDelete.mock.invocationCallOrder[0],
    );
  });

  it("returns 404 when deleting the actor's nonexistent own account", async () => {
    userRepo.findOne.mockResolvedValue(null);

    await expect(
      service.removeUser(5, { userId: 5, role: UserRoles.USER }),
    ).rejects.toThrow(NotFoundException);
  });

  it('allows a USER to deactivate their own account and records the audit event', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: true,
    });

    await service.updateUserStatus(
      5,
      { isActive: false },
      { userId: 5, role: UserRoles.USER },
    );

    expect(userRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 5, isActive: false }),
    );
    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_STATUS_CHANGED',
        actorId: 5,
        actorRole: UserRoles.USER,
        targetId: 5,
        metadata: { oldIsActive: true, newIsActive: false },
      }),
    );
  });

  it('allows STAFF to deactivate their own account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.STAFF,
      isActive: true,
    });

    await service.updateUserStatus(
      5,
      { isActive: false },
      { userId: 5, role: UserRoles.STAFF },
    );

    expect(userRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ isActive: false }),
    );
  });

  it.each([UserRoles.USER, UserRoles.STAFF])(
    'prevents %s from deactivating another account',
    async (role) => {
      await expect(
        service.updateUserStatus(5, { isActive: false }, { userId: 6, role }),
      ).rejects.toThrow(ForbiddenException);
    },
  );

  it('allows ADMIN to deactivate another account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: true,
    });

    await service.updateUserStatus(
      5,
      { isActive: false },
      { userId: 1, role: UserRoles.ADMIN },
    );

    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'USER_STATUS_CHANGED',
        actorId: 1,
        actorRole: UserRoles.ADMIN,
        targetId: 5,
      }),
    );
  });

  it('allows ADMIN to reactivate another account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 5,
      role: UserRoles.USER,
      isActive: false,
    });

    await service.updateUserStatus(
      5,
      { isActive: true },
      { userId: 1, role: UserRoles.ADMIN },
    );

    expect(userRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 5, isActive: true }),
    );
  });

  it.each([UserRoles.USER, UserRoles.STAFF])(
    'prevents %s from reactivating their own account',
    async (role) => {
      userRepo.findOne.mockResolvedValue({
        userId: 5,
        role,
        isActive: false,
      });

      await expect(
        service.updateUserStatus(
          5,
          { isActive: true },
          { userId: 5, role },
        ),
      ).rejects.toThrow(ForbiddenException);
    },
  );

  it('prevents ADMIN from deactivating their own account', async () => {
    userRepo.findOne.mockResolvedValue({
      userId: 1,
      role: UserRoles.ADMIN,
      isActive: true,
    });

    await expect(
      service.updateUserStatus(
        1,
        { isActive: false },
        { userId: 1, role: UserRoles.ADMIN },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('returns 400 when isActive is missing', async () => {
    await expect(
      service.updateUserStatus(
        5,
        {},
        { userId: 1, role: UserRoles.ADMIN },
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('returns 404 when changing the status of a nonexistent account', async () => {
    userRepo.findOne.mockResolvedValue(null);

    await expect(
      service.updateUserStatus(
        5,
        { isActive: false },
        { userId: 1, role: UserRoles.ADMIN },
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it.each([true, false])(
    'returns 409 when the account is already %s',
    async (isActive) => {
      userRepo.findOne.mockResolvedValue({
        userId: 5,
        role: UserRoles.USER,
        isActive,
      });

      await expect(
        service.updateUserStatus(
          5,
          { isActive },
          { userId: 1, role: UserRoles.ADMIN },
        ),
      ).rejects.toThrow(ConflictException);
    },
  );

  it('prevents users from changing status when supplying another account ID', async () => {
    await expect(
      service.updateUserStatus(
        5,
        { isActive: false },
        { userId: 6, role: UserRoles.USER },
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
