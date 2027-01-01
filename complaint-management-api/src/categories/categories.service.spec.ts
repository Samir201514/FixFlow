import { NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import { CategoriesService } from './categories.service.js';
import type { Category } from './entities/category.entity.js';
import type { Department } from '../department/entities/department.entity.js';
import type { Complaint } from '../complaints/entities/complaint.entity.js';

describe('CategoriesService audit events', () => {
  let service: CategoriesService;
  let categoryRepo: {
    findOne: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let departmentRepo: { findOne: ReturnType<typeof vi.fn> };
  let complaintRepo: { count: ReturnType<typeof vi.fn> };
  let auditService: { recordSafe: ReturnType<typeof vi.fn> };
  const actor: IAuthUser = {
    userId: 1,
    email: 'admin@example.test',
    role: UserRoles.ADMIN,
  };

  beforeEach(() => {
    categoryRepo = {
      findOne: vi.fn(),
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        andWhere: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(null),
      }),
      create: vi.fn((input) => ({ categoryId: 8, ...input })),
      save: vi.fn(),
    };
    departmentRepo = {
      findOne: vi.fn().mockResolvedValue({
        departmentId: 3,
        name: 'Facilities',
        isActive: true,
      }),
    };
    complaintRepo = { count: vi.fn().mockResolvedValue(0) };
    auditService = { recordSafe: vi.fn().mockResolvedValue(undefined) };
    service = new CategoriesService(
      categoryRepo as unknown as Repository<Category>,
      departmentRepo as unknown as Repository<Department>,
      complaintRepo as unknown as Repository<Complaint>,
      auditService as never,
    );
  });

  it('records CATEGORY_CREATED with the authenticated actor and safe metadata', async () => {
    categoryRepo.save.mockResolvedValue({
      categoryId: 8,
      name: 'Electrical',
      departmentId: 3,
      isActive: true,
    });

    await service.create(
      { departmentId: 3, name: 'Electrical', defaultPriority: undefined },
      actor,
    );

    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        category: AuditCategory.ADMIN,
        action: 'CATEGORY_CREATED',
        actorId: 1,
        actorRole: UserRoles.ADMIN,
        targetType: 'Category',
        targetId: 8,
        metadata: {
          name: 'Electrical',
          departmentId: 3,
        },
      }),
    );
  });

  it('does not record CATEGORY_CREATED when the department is missing', async () => {
    departmentRepo.findOne.mockResolvedValue(null);

    await expect(
      service.create({ departmentId: 99, name: 'Electrical' }, actor),
    ).rejects.toThrow(NotFoundException);

    expect(auditService.recordSafe).not.toHaveBeenCalled();
  });
});
