import { NotFoundException } from '@nestjs/common';
import { EntityManager, Repository } from 'typeorm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import { AuditService } from './audit.service.js';
import { AuditLog } from './entities/audit.entity.js';

describe('AuditService', () => {
  let service: AuditService;
  let repo: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    createQueryBuilder: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    repo = {
      create: vi.fn((input) => ({ ...input })),
      save: vi.fn((entity) => Promise.resolve({ auditId: 1, ...entity })),
      findOne: vi.fn(),
      createQueryBuilder: vi.fn(),
    };
    service = new AuditService(repo as unknown as Repository<AuditLog>);
  });

  it('strips sensitive keys from metadata before persisting', async () => {
    const saved = await service.record({
      category: AuditCategory.AUTH,
      action: 'USER_LOGIN',
      actorId: 10,
      actorRole: 'USER',
      targetType: 'User',
      targetId: 10,
      metadata: {
        sessionId: 'sess-1',
        password: 'plain-password',
        refreshToken: 'secret-refresh',
        accessToken: 'secret-access',
        otp: '12345',
        nested: {
          resetToken: 'secret-reset',
          safeField: 'ok',
        },
      },
    });

    expect(saved.metadata).toEqual({
      sessionId: 'sess-1',
      nested: { safeField: 'ok' },
    });
  });

  it('uses transactional EntityManager when provided', async () => {
    const txRepo = {
      create: vi.fn((input) => ({ ...input })),
      save: vi.fn((entity) => Promise.resolve({ auditId: 9, ...entity })),
    };
    const getRepositoryMock = vi.fn().mockReturnValue(txRepo);
    const manager = {
      getRepository: getRepositoryMock,
    } as unknown as EntityManager;

    const saved = await service.record(
      {
        category: AuditCategory.COMPLAINT,
        action: 'COMPLAINT_STATUS_CHANGED',
        actorId: 1,
        targetType: 'Complaint',
        targetId: 5,
      },
      manager,
    );

    expect(getRepositoryMock).toHaveBeenCalledWith(AuditLog);
    expect(txRepo.save).toHaveBeenCalled();
    expect(repo.save).not.toHaveBeenCalled();
    expect(saved.auditId).toBe(9);
  });

  it('recordSafe swallows persistence errors without throwing', async () => {
    repo.save.mockRejectedValueOnce(new Error('DB down'));

    await expect(
      service.recordSafe({
        category: AuditCategory.ADMIN,
        action: 'USER_DELETED',
        actorId: 1,
      }),
    ).resolves.toBeUndefined();
  });

  it('findAll returns paginated audit events with filters', async () => {
    const qb = {
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([
        [
          {
            auditId: 1,
            category: AuditCategory.ADMIN,
            action: 'USER_ROLE_CHANGED',
          },
        ],
        1,
      ]),
    };
    repo.createQueryBuilder.mockReturnValue(qb);

    const result = await service.findAll({
      page: 1,
      limit: 10,
      category: AuditCategory.ADMIN,
      actorId: 1,
    });

    expect(qb.andWhere).toHaveBeenCalledWith('audit.category = :category', {
      category: AuditCategory.ADMIN,
    });
    expect(qb.andWhere).toHaveBeenCalledWith('audit.actorId = :actorId', {
      actorId: 1,
    });
    expect(result.data).toHaveLength(1);
    expect(result.meta.total).toBe(1);
  });

  it('applies target and date filters to audit queries', async () => {
    const qb = {
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      addOrderBy: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      getManyAndCount: vi.fn().mockResolvedValue([[], 0]),
    };
    repo.createQueryBuilder.mockReturnValue(qb);

    await service.findAll({
      page: 1,
      limit: 10,
      targetType: 'Complaint',
      targetId: 42,
      from: '2026-12-01T00:00:00.000Z',
      to: '2026-12-31T23:59:59.999Z',
    });

    expect(qb.andWhere).toHaveBeenCalledWith(
      'audit.targetType = :targetType',
      { targetType: 'Complaint' },
    );
    expect(qb.andWhere).toHaveBeenCalledWith('audit.targetId = :targetId', {
      targetId: 42,
    });
    expect(qb.andWhere).toHaveBeenCalledWith(
      'audit.createdAt >= :from',
      { from: new Date('2026-12-01T00:00:00.000Z') },
    );
    expect(qb.andWhere).toHaveBeenCalledWith(
      'audit.createdAt <= :to',
      { to: new Date('2026-12-31T23:59:59.999Z') },
    );
  });

  it('findOne throws NotFoundException when audit event does not exist', async () => {
    repo.findOne.mockResolvedValueOnce(null);
    await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
  });
});
