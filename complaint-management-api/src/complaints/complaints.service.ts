import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { Complaint } from './entities/complaint.entity.js';
import { CreateComplaintDto } from './dto/create-complaint.dto.js';
import { UpdateComplaintDto } from './dto/update-complaint.dto.js';
import { ReviewComplaintDto } from './dto/review-complaint.dto.js';
import { ReopenComplaintDto } from './dto/reopen-complaint.dto.js';
import { ComplaintQueryDto } from './dto/complaint-query.dto.js';
import { ComplaintStatus } from '../common/enums/complaint-status.enum.js';
import { assertTransition } from '../common/utils/complaint-transition.js';
import {
  buildTemporaryTrackingCode,
  buildTrackingCode,
} from '../common/utils/tracking-code.js';
import { Category } from '../categories/entities/category.entity.js';
import { ComplaintAssignment } from '../complaint-assignments/entities/complaint-assignment.entity.js';
import { AssignmentStatus } from '../common/enums/assignment-status.enum.js';
import { Tag } from '../tag/entities/tag.entity.js';
import { ComplaintHistoryService } from '../complaint-history/complaint-history.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { NotificationType } from '../common/enums/notification-type.enum.js';
import { UserRoles as Role } from '../common/enums/user-roles.enum.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import { paginate } from '../common/pagination/pagination.util.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditCategory } from '../common/enums/audit-category.enum.js';

const ACTIVE_STATUSES = [AssignmentStatus.ACTIVE, AssignmentStatus.ACCEPTED];

@Injectable()
export class ComplaintsService {
  constructor(
    @InjectRepository(Complaint)
    private readonly complaintRepo: Repository<Complaint>,
    @InjectRepository(Category)
    private readonly categoryRepo: Repository<Category>,
    @InjectRepository(ComplaintAssignment)
    private readonly assignmentRepo: Repository<ComplaintAssignment>,
    private readonly dataSource: DataSource,
    private readonly historyService: ComplaintHistoryService,
    private readonly notificationsService: NotificationsService,
    @Optional() private readonly auditService?: AuditService,
  ) {}
  async assertCanView(
    complaintId: number,
    user: IAuthUser,
  ): Promise<Complaint> {
    const complaint = await this.complaintRepo.findOne({
      where: { complaintId },
    });
    if (!complaint) throw new NotFoundException('Complaint not found');
    if (user.role === Role.ADMIN) return complaint;
    if (complaint.reporterId === user.userId) return complaint;
    if (user.role === Role.STAFF) {
      const assigned = await this.assignmentRepo
        .createQueryBuilder('a')
        .innerJoin('a.staffProfile', 'sp')
        .where('a.complaintId = :complaintId', { complaintId })
        .andWhere('sp.userId = :userId', { userId: user.userId })
        .andWhere('a.status IN (:...activeStatuses)', {
          activeStatuses: ACTIVE_STATUSES,
        })
        .getExists();
      if (assigned) return complaint;
    }
    throw new ForbiddenException('You do not have access to this complaint');
  }

  async create(reporterId: number, dto: CreateComplaintDto) {
    const category = await this.categoryRepo.findOne({
      where: { categoryId: dto.categoryId },
    });
    if (!category || !category.isActive) {
      throw new NotFoundException('Category not found');
    }
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const complaint = qr.manager.create(Complaint, {
        reporterId,
        categoryId: dto.categoryId,
        title: dto.title,
        description: dto.description,
        location: dto.location,
        priority: category.defaultPriority,
        status: ComplaintStatus.SUBMITTED,
        trackingCode: buildTemporaryTrackingCode(),
      });
      if (dto.tagIds?.length) {
        const uniqueTagIds = [...new Set(dto.tagIds)];
        const tags = await qr.manager.findBy(Tag, {
          tagId: In(uniqueTagIds),
        });
        if (tags.length !== uniqueTagIds.length) {
          const foundTagIds = new Set(tags.map((tag) => tag.tagId));
          const missingTagIds = uniqueTagIds.filter(
            (tagId) => !foundTagIds.has(tagId),
          );
          throw new BadRequestException(
            `Invalid tag IDs: ${missingTagIds.join(', ')}`,
          );
        }
        complaint.tags = tags;
      }
      await qr.manager.save(complaint);
      complaint.trackingCode = buildTrackingCode(
        complaint.complaintId,
        complaint.createdAt,
      );
      await qr.manager.save(complaint);
      await this.historyService.record(qr.manager, {
        complaintId: complaint.complaintId,
        changedById: reporterId,
        oldStatus: null,
        newStatus: ComplaintStatus.SUBMITTED,
        remarks: 'Complaint submitted',
      });
      await this.auditService?.record(
        {
          category: AuditCategory.COMPLAINT,
          action: 'COMPLAINT_CREATED',
          actorId: reporterId,
          targetType: 'Complaint',
          targetId: complaint.complaintId,
          metadata: {
            trackingCode: complaint.trackingCode,
            categoryId: complaint.categoryId,
            priority: complaint.priority,
          },
        },
        qr.manager,
      );
      await qr.commitTransaction();
      const { tags: _tags, ...responseComplaint } = complaint;
      return {
        message: 'Complaint created successfully',
        data: responseComplaint,
      };
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }
  }

  async findAll(query: ComplaintQueryDto) {
    return await this.buildListQuery(query);
  }

  async findMine(reporterId: number, query: ComplaintQueryDto) {
    return await this.buildListQuery(query, reporterId);
  }

  private async buildListQuery(query: ComplaintQueryDto, reporterId?: number) {
    const { page, limit } = query;
    const qb = this.complaintRepo
      .createQueryBuilder('c')
      .innerJoin('c.category', 'cat')
      .addSelect(['cat.categoryId', 'cat.name'])
      .innerJoin('c.reporter', 'u')
      .addSelect(['u.userId', 'u.name']);
    if (reporterId !== undefined) {
      qb.andWhere('c.reporterId = :reporterId', { reporterId });
    }
    if (query.status)
      qb.andWhere('c.status = :status', { status: query.status });
    if (query.priority) {
      qb.andWhere('c.priority = :priority', { priority: query.priority });
    }
    if (query.categoryId) {
      qb.andWhere('c.categoryId = :categoryId', {
        categoryId: query.categoryId,
      });
    }
    if (query.tagId) {
      qb.innerJoin('c.tags', 'filterTag').andWhere('filterTag.tagId = :tagId', {
        tagId: query.tagId,
      });
    }
    if (query.from && query.to && new Date(query.from) > new Date(query.to)) {
      throw new BadRequestException('from must not be after to');
    }
    if (query.from) {
      qb.andWhere('c.createdAt >= :fromDate', {
        fromDate: new Date(query.from),
      });
    }
    if (query.to) {
      const toExclusive = new Date(query.to);
      toExclusive.setUTCHours(0, 0, 0, 0);
      toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
      qb.andWhere('c.createdAt < :toExclusive', { toExclusive });
    }
    if (query.search) {
      const term = `%${query.search.replace(/[\\%_]/g, '\\$&')}%`;
      qb.andWhere('(c.title ILIKE :term OR c.trackingCode ILIKE :term)', {
        term,
      });
    }
    const [rows, total] = await qb
      .orderBy('c.createdAt', 'DESC')
      .addOrderBy('c.complaintId', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    const items = rows.map((c) => ({
      complaintId: c.complaintId,
      trackingCode: c.trackingCode,
      title: c.title,
      location: c.location,
      priority: c.priority,
      status: c.status,
      createdAt: c.createdAt,
      category: { categoryId: c.category.categoryId, name: c.category.name },
      reporter: { userId: c.reporter.userId, name: c.reporter.name },
    }));
    return {
      message: 'Complaints retrieved successfully',
      data: items,
      ...paginate(page, limit, total),
    };
  }
  async findOne(id: number, user: IAuthUser) {
    await this.assertCanView(id, user);
    const data = await this.loadDetail(id);
    return { message: 'Complaint retrieved successfully', data };
  }
  async findByTrackingCode(trackingCode: string, user: IAuthUser) {
    const found = await this.complaintRepo.findOne({ where: { trackingCode } });
    if (!found) throw new NotFoundException('Complaint not found');
    return await this.findOne(found.complaintId, user);
  }

  private async loadDetail(id: number) {
    const complaint = await this.complaintRepo
      .createQueryBuilder('c')
      .innerJoin('c.category', 'cat')
      .addSelect(['cat.categoryId', 'cat.name'])
      .innerJoin('c.reporter', 'u')
      .addSelect(['u.userId', 'u.name'])
      .leftJoinAndSelect('c.tags', 'tag')
      .leftJoinAndSelect(
        'c.assignments',
        'a',
        'a.status IN (:...activeStatuses)',
        { activeStatuses: ACTIVE_STATUSES },
      )
      .leftJoin('a.staffProfile', 'sp')
      .addSelect(['sp.staffProfileId', 'sp.designation'])
      .leftJoin('sp.user', 'su')
      .addSelect(['su.userId', 'su.name'])
      .where('c.complaintId = :id', { id })
      .getOne();
    if (!complaint) throw new NotFoundException('Complaint not found');
    const { tags, assignments, ...rest } = complaint;
    const current = assignments?.[0];
    return {
      ...rest,
      tags: (tags ?? []).map(({ tagId, name }) => ({ tagId, name })),
      currentAssignment: current
        ? {
            assignmentId: current.assignmentId,
            status: current.status,
            assignedAt: current.assignedAt,
            staffProfile: {
              staffProfileId: current.staffProfile.staffProfileId,
              designation: current.staffProfile.designation,
              name: current.staffProfile.user.name,
            },
          }
        : null,
    };
  }

  async getHistory(id: number, user: IAuthUser) {
    await this.assertCanView(id, user);

    const history = await this.historyService.findByComplaint(id);

    const data = history.map(({ historyId: _historyId, ...rest }) => rest);

    return { message: 'History retrieved successfully', data };
  }

  async update(id: number, dto: UpdateComplaintDto, user: IAuthUser) {
    const complaint = await this.loadEditable(id, user);
    const oldCategoryId = complaint.categoryId;
    const oldTitle = complaint.title;
    const oldDescription = complaint.description;
    const oldLocation = complaint.location;
    if (dto.categoryId !== undefined) {
      await this.assertActiveCategory(
        this.categoryRepo.manager,
        dto.categoryId,
      );
    }
    Object.assign(complaint, dto);
    await this.complaintRepo.save(complaint);
    const changedFields: string[] = [];
    if (dto.categoryId !== undefined && dto.categoryId !== oldCategoryId) {
      changedFields.push('categoryId');
    }
    if (dto.title !== undefined && dto.title !== oldTitle) {
      changedFields.push('title');
    }
    if (
      dto.description !== undefined &&
      dto.description !== oldDescription
    ) {
      changedFields.push('description');
    }
    if (dto.location !== undefined && dto.location !== oldLocation) {
      changedFields.push('location');
    }

    const metadata: Record<string, unknown> = { changedFields };
    if (dto.categoryId !== undefined && dto.categoryId !== oldCategoryId) {
      metadata.categoryId = {
        old: oldCategoryId,
        new: complaint.categoryId,
      };
    }
    await this.auditService?.recordSafe({
      category: AuditCategory.COMPLAINT,
      action: 'COMPLAINT_UPDATED',
      actorId: user.userId,
      actorRole: user.role,
      targetType: 'Complaint',
      targetId: complaint.complaintId,
      metadata,
    });
    return { message: 'Complaint updated successfully', data: complaint };
  }
  async remove(id: number, user: IAuthUser) {
    const complaint = await this.loadEditable(id, user);
    const activeCount = await this.assignmentRepo.count({
      where: {
        complaintId: complaint.complaintId,
        status: In(ACTIVE_STATUSES),
      },
    });
    if (activeCount > 0) {
      throw new ConflictException('The complaint has an active assignment');
    }
    await this.complaintRepo.softDelete(complaint.complaintId);
    await this.auditService?.recordSafe({
      category: AuditCategory.COMPLAINT,
      action: 'COMPLAINT_DELETED',
      actorId: user.userId,
      actorRole: user.role,
      targetType: 'Complaint',
      targetId: complaint.complaintId,
      metadata: { trackingCode: complaint.trackingCode },
    });
    return { message: 'Complaint deleted successfully', data: null };
  }
  private async loadEditable(id: number, user: IAuthUser): Promise<Complaint> {
    const complaint = await this.complaintRepo.findOne({
      where: { complaintId: id },
    });
    if (!complaint) throw new NotFoundException('Complaint not found');
    if (user.role !== Role.ADMIN && complaint.reporterId !== user.userId) {
      throw new ForbiddenException('You can only change your own complaints');
    }
    if (complaint.status === ComplaintStatus.CLOSED) {
      throw new ConflictException('A closed complaint cannot be changed');
    }
    if (
      user.role === Role.USER &&
      complaint.status !== ComplaintStatus.SUBMITTED
    ) {
      throw new ConflictException(
        'You can edit a complaint only while it is SUBMITTED',
      );
    }
    return complaint;
  }
  async review(id: number, dto: ReviewComplaintDto, admin: IAuthUser) {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const complaint = await this.lockComplaint(qr.manager, id);
      const oldStatus = complaint.status;
      assertTransition(oldStatus, ComplaintStatus.UNDER_REVIEW, Role.ADMIN);
      if (dto.categoryId !== undefined) {
        await this.assertActiveCategory(qr.manager, dto.categoryId);
        complaint.categoryId = dto.categoryId;
      }
      if (dto.priority) complaint.priority = dto.priority;
      complaint.status = ComplaintStatus.UNDER_REVIEW;
      await qr.manager.save(complaint);
      await this.historyService.record(qr.manager, {
        complaintId: id,
        changedById: admin.userId,
        oldStatus,
        newStatus: ComplaintStatus.UNDER_REVIEW,
        remarks: dto.remarks ?? 'Complaint is under review',
      });
      await this.notificationsService.createMany(qr.manager, [
        {
          userId: complaint.reporterId,
          complaintId: id,
          type: NotificationType.STATUS_UPDATE,
          title: 'Complaint under review',
          message: `Your complaint ${complaint.trackingCode} is being reviewed.`,
        },
      ]);
      await this.auditService?.record(
        {
          category: AuditCategory.COMPLAINT,
          action: 'COMPLAINT_STATUS_CHANGED',
          actorId: admin.userId,
          actorRole: admin.role,
          targetType: 'Complaint',
          targetId: id,
          metadata: {
            oldStatus,
            newStatus: ComplaintStatus.UNDER_REVIEW,
            priority: complaint.priority,
          },
        },
        qr.manager,
      );
      await qr.commitTransaction();
      return { message: 'Complaint reviewed successfully', data: complaint };
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }
  }
  async confirm(id: number, user: IAuthUser) {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const complaint = await this.lockComplaint(qr.manager, id);
      if (complaint.reporterId !== user.userId) {
        throw new ForbiddenException('Only the reporter can confirm');
      }
      const oldStatus = complaint.status;
      assertTransition(oldStatus, ComplaintStatus.CLOSED, Role.USER);
      complaint.status = ComplaintStatus.CLOSED;
      await qr.manager.save(complaint);
      await this.historyService.record(qr.manager, {
        complaintId: id,
        changedById: user.userId,
        oldStatus,
        newStatus: ComplaintStatus.CLOSED,
        remarks: 'Resolution confirmed by the reporter',
      });
      const lastAssignment = await this.findLatestAssignment(qr.manager, id);
      if (lastAssignment) {
        await this.notificationsService.createMany(qr.manager, [
          {
            userId: lastAssignment.assignedById,
            complaintId: id,
            type: NotificationType.STATUS_UPDATE,
            title: 'Complaint closed',
            message: `Complaint ${complaint.trackingCode} was closed by the reporter.`,
          },
        ]);
      }
      await this.auditService?.record(
        {
          category: AuditCategory.COMPLAINT,
          action: 'COMPLAINT_STATUS_CHANGED',
          actorId: user.userId,
          actorRole: user.role,
          targetType: 'Complaint',
          targetId: id,
          metadata: { oldStatus, newStatus: ComplaintStatus.CLOSED },
        },
        qr.manager,
      );
      await qr.commitTransaction();
      return { message: 'Complaint closed successfully', data: complaint };
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }
  }
  async reopen(id: number, dto: ReopenComplaintDto, user: IAuthUser) {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const complaint = await this.lockComplaint(qr.manager, id);
      if (complaint.reporterId !== user.userId) {
        throw new ForbiddenException('Only the reporter can reopen');
      }
      const oldStatus = complaint.status;
      assertTransition(oldStatus, ComplaintStatus.REOPENED, Role.USER);
      complaint.status = ComplaintStatus.REOPENED;
      complaint.resolvedAt = null;
      await qr.manager.save(complaint);
      await this.historyService.record(qr.manager, {
        complaintId: id,
        changedById: user.userId,
        oldStatus,
        newStatus: ComplaintStatus.REOPENED,
        remarks: dto.reason,
      });
      const lastAssignment = await this.findLatestAssignment(qr.manager, id);
      if (lastAssignment) {
        await this.notificationsService.createMany(qr.manager, [
          {
            userId: lastAssignment.assignedById,
            complaintId: id,
            type: NotificationType.STATUS_UPDATE,
            title: 'Complaint reopened',
            message: `Complaint ${complaint.trackingCode} was reopened: ${dto.reason}`,
          },
        ]);
      }
      await this.auditService?.record(
        {
          category: AuditCategory.COMPLAINT,
          action: 'COMPLAINT_STATUS_CHANGED',
          actorId: user.userId,
          actorRole: user.role,
          targetType: 'Complaint',
          targetId: id,
          metadata: {
            oldStatus,
            newStatus: ComplaintStatus.REOPENED,
            reason: dto.reason,
          },
        },
        qr.manager,
      );
      await qr.commitTransaction();
      return { message: 'Complaint reopened successfully', data: complaint };
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }
  }

  private async lockComplaint(manager: EntityManager, id: number) {
    const complaint = await manager.findOne(Complaint, {
      where: { complaintId: id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!complaint) throw new NotFoundException('Complaint not found');
    return complaint;
  }

  private async assertActiveCategory(
    manager: EntityManager,
    categoryId: number,
  ) {
    const category = await manager.findOne(Category, { where: { categoryId } });
    if (!category || !category.isActive) {
      throw new NotFoundException('Category not found');
    }
    return category;
  }

  private async findLatestAssignment(
    manager: EntityManager,
    complaintId: number,
  ) {
    return await manager.findOne(ComplaintAssignment, {
      where: { complaintId },
      order: { assignedAt: 'DESC', assignmentId: 'DESC' },
    });
  }
}
