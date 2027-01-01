import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import { paginate } from '../common/pagination/pagination.util.js';
import { AuditQueryDto } from './dto/audit-query.dto.js';
import { AuditLog } from './entities/audit.entity.js';

export interface RecordAuditEventInput {
  category: AuditCategory;
  action: string;
  actorId?: number | null;
  actorRole?: string | null;
  targetType?: string | null;
  targetId?: number | null;
  metadata?: Record<string, unknown> | null;
}

const SENSITIVE_KEY_PATTERN =
  /password|token|secret|otp|authorization|cookie|jwt/i;

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeValue(item, depth + 1));
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === 'object') {
    const sanitized: Record<string, unknown> = {};
    for (const [key, entryValue] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        continue;
      }
      sanitized[key] = sanitizeValue(entryValue, depth + 1);
    }
    return sanitized;
  }

  return value;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  async record(
    input: RecordAuditEventInput,
    manager?: EntityManager,
  ): Promise<AuditLog> {
    const repo = manager ? manager.getRepository(AuditLog) : this.auditRepo;
    const sanitizedMetadata =
      input.metadata && typeof input.metadata === 'object'
        ? (sanitizeValue(input.metadata) as Record<string, unknown>)
        : null;

    const entry = repo.create({
      category: input.category,
      action: input.action,
      actorId: input.actorId ?? null,
      actorRole: input.actorRole ?? null,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      metadata:
        sanitizedMetadata && Object.keys(sanitizedMetadata).length > 0
          ? sanitizedMetadata
          : null,
    });

    return repo.save(entry);
  }

  async recordSafe(
    input: RecordAuditEventInput,
    manager?: EntityManager,
  ): Promise<void> {
    try {
      await this.record(input, manager);
    } catch (error) {
      this.logger.warn(
        `Failed to record audit event ${input.category}:${input.action}`,
        error instanceof Error ? error.message : undefined,
      );
    }
  }

  async findAll(query: AuditQueryDto) {
    const { page, limit } = query;
    const qb = this.auditRepo.createQueryBuilder('audit');

    if (query.category) {
      qb.andWhere('audit.category = :category', { category: query.category });
    }
    if (query.action) {
      qb.andWhere('audit.action = :action', { action: query.action });
    }
    if (query.actorId !== undefined) {
      qb.andWhere('audit.actorId = :actorId', { actorId: query.actorId });
    }
    if (query.targetType) {
      qb.andWhere('audit.targetType = :targetType', {
        targetType: query.targetType,
      });
    }
    if (query.targetId !== undefined) {
      qb.andWhere('audit.targetId = :targetId', { targetId: query.targetId });
    }
    if (query.from) {
      qb.andWhere('audit.createdAt >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      qb.andWhere('audit.createdAt <= :to', { to: new Date(query.to) });
    }

    const [items, total] = await qb
      .orderBy('audit.createdAt', 'DESC')
      .addOrderBy('audit.auditId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      message: 'Audit events retrieved successfully',
      data: items,
      ...paginate(page, limit, total),
    };
  }

  async findOne(id: number) {
    const event = await this.auditRepo.findOne({ where: { auditId: id } });
    if (!event) {
      throw new NotFoundException('Audit event not found');
    }
    return {
      message: 'Audit event retrieved successfully',
      data: event,
    };
  }
}
