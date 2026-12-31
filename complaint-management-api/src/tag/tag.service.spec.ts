import { ConflictException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource, Repository } from 'typeorm';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import { TagsService } from './tag.service.js';
import type { Tag } from './entities/tag.entity.js';

describe('TagsService audit events', () => {
  let service: TagsService;
  let tagRepo: {
    createQueryBuilder: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
  };
  let auditService: { recordSafe: ReturnType<typeof vi.fn> };
  const actor: IAuthUser = {
    userId: 1,
    email: 'admin@example.test',
    role: UserRoles.ADMIN,
  };

  beforeEach(() => {
    tagRepo = {
      createQueryBuilder: vi.fn().mockReturnValue({
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue(null),
      }),
      create: vi.fn((input) => ({ tagId: 9, ...input })),
      save: vi.fn(),
    };
    auditService = { recordSafe: vi.fn().mockResolvedValue(undefined) };
    service = new TagsService(
      tagRepo as unknown as Repository<Tag>,
      {} as DataSource,
      auditService as never,
    );
  });

  it('records TAG_CREATED with the authenticated actor and safe metadata', async () => {
    tagRepo.save.mockResolvedValue({
      tagId: 9,
      name: 'Urgent',
      description: 'Needs attention',
    });

    await service.create({ name: 'Urgent', description: 'Needs attention' }, actor);

    expect(auditService.recordSafe).toHaveBeenCalledWith(
      expect.objectContaining({
        category: AuditCategory.ADMIN,
        action: 'TAG_CREATED',
        actorId: 1,
        actorRole: UserRoles.ADMIN,
        targetType: 'Tag',
        targetId: 9,
        metadata: { name: 'Urgent' },
      }),
    );
  });

  it('does not record TAG_CREATED when duplicate creation fails', async () => {
    tagRepo.createQueryBuilder.mockReturnValue({
      where: vi.fn().mockReturnThis(),
      getOne: vi.fn().mockResolvedValue({ tagId: 2, name: 'Urgent' }),
    });

    await expect(
      service.create({ name: 'Urgent' }, actor),
    ).rejects.toThrow(ConflictException);

    expect(auditService.recordSafe).not.toHaveBeenCalled();
  });
});
