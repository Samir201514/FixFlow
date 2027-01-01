import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComplaintAssignmentService } from './complaint-assignments.service.js';
import { AssignmentStatus } from '../common/enums/assignment-status.enum.js';
import { ComplaintStatus } from '../common/enums/complaint-status.enum.js';
import { UserRoles as Role } from '../common/enums/user-roles.enum.js';
import { AuditCategory } from '../common/enums/audit-category.enum.js';
import { User } from '../users/entities/user.entity.js';

describe('ComplaintAssignmentService', () => {
  let service: ComplaintAssignmentService;
  let assignmentRepo: any;
  let staffRepo: any;
  let dataSource: any;
  let historyService: any;
  let notificationsService: any;
  let auditService: any;
  let qr: any;

  const adminUser: any = {
    userId: 1,
    role: Role.ADMIN,
    email: 'admin@test.com',
  };
  const staffUser: any = {
    userId: 20,
    role: Role.STAFF,
    email: 'staff@test.com',
  };

  beforeEach(() => {
    qr = {
      connect: vi.fn(),
      startTransaction: vi.fn(),
      commitTransaction: vi.fn(),
      rollbackTransaction: vi.fn(),
      release: vi.fn(),
      manager: {
        findOne: vi.fn(),
        exists: vi.fn(),
        create: vi.fn((_entity, data) => data),
        save: vi.fn((data) => Promise.resolve(data)),
      },
    };

    assignmentRepo = {
      createQueryBuilder: vi.fn(),
    };

    staffRepo = {
      findOne: vi.fn(),
    };

    dataSource = {
      createQueryRunner: vi.fn().mockReturnValue(qr),
    };

    historyService = {
      record: vi.fn().mockResolvedValue({}),
    };

    notificationsService = {
      createMany: vi.fn().mockResolvedValue([]),
    };

    auditService = {
      record: vi.fn().mockResolvedValue({}),
      recordSafe: vi.fn().mockResolvedValue(undefined),
    };

    service = new ComplaintAssignmentService(
      assignmentRepo,
      staffRepo,
      dataSource,
      historyService,
      notificationsService,
      auditService,
    );
  });

  describe('assign', () => {
    it('should assign an UNDER_REVIEW complaint to a valid department staff member', async () => {
      const complaint = {
        complaintId: 101,
        trackingCode: 'CMP-101',
        status: ComplaintStatus.UNDER_REVIEW,
        categoryId: 5,
        reporterId: 50,
      };
      const staffProfile = {
        staffProfileId: 2,
        userId: 20,
        departmentId: 3,
        isAvailable: true,
        user: {
          userId: 20,
          name: 'Tech Staff',
          isActive: true,
          role: Role.STAFF,
        },
      };

      qr.manager.findOne
        .mockResolvedValueOnce(complaint) // lockComplaint
        .mockResolvedValueOnce(staffProfile) // checkStaffForComplaint -> StaffProfile
        .mockResolvedValueOnce(staffProfile.user) // lock active staff account
        .mockResolvedValueOnce({ categoryId: 5, departmentId: 3 }); // Category

      qr.manager.exists.mockResolvedValue(false);

      const res = await service.assign(
        { complaintId: 101, staffProfileId: 2, assignmentNote: 'Urgent' },
        adminUser,
      );

      expect(complaint.status).toBe(ComplaintStatus.ASSIGNED);
      expect(historyService.record).toHaveBeenCalledOnce();
      expect(notificationsService.createMany).toHaveBeenCalledOnce();
      expect(qr.commitTransaction).toHaveBeenCalledOnce();
      expect(qr.release).toHaveBeenCalledOnce();
      expect(res.data.complaintStatus).toBe(ComplaintStatus.ASSIGNED);
      expect(qr.manager.findOne).toHaveBeenCalledWith(User, {
        where: { userId: staffProfile.userId },
        lock: { mode: 'pessimistic_write' },
      });
    });

    it('should throw ConflictException if complaint is not UNDER_REVIEW', async () => {
      qr.manager.findOne.mockResolvedValueOnce({
        complaintId: 101,
        status: ComplaintStatus.ASSIGNED,
      });

      await expect(
        service.assign({ complaintId: 101, staffProfileId: 2 }, adminUser),
      ).rejects.toThrow(ConflictException);

      expect(qr.rollbackTransaction).toHaveBeenCalledOnce();
      expect(qr.release).toHaveBeenCalledOnce();
    });

    it('should throw BadRequestException if staff department does not match complaint category', async () => {
      qr.manager.findOne
        .mockResolvedValueOnce({
          complaintId: 101,
          status: ComplaintStatus.UNDER_REVIEW,
          categoryId: 5,
        })
        .mockResolvedValueOnce({
          staffProfileId: 2,
          userId: 20,
          departmentId: 99,
          isAvailable: true,
          user: { isActive: true, role: Role.STAFF },
        })
        .mockResolvedValueOnce({
          userId: 20,
          isActive: true,
          role: Role.STAFF,
        })
        .mockResolvedValueOnce({ categoryId: 5, departmentId: 3 });

      qr.manager.exists.mockResolvedValue(false);

      await expect(
        service.assign({ complaintId: 101, staffProfileId: 2 }, adminUser),
      ).rejects.toThrow(BadRequestException);

      expect(qr.rollbackTransaction).toHaveBeenCalledOnce();
    });
  });

  describe('reassign', () => {
    it('should throw BadRequestException when reassigning to the same staff member', async () => {
      const oldAssignment = {
        assignmentId: 10,
        complaintId: 101,
        staffProfileId: 2,
        status: AssignmentStatus.ACTIVE,
      };
      const complaint = {
        complaintId: 101,
        status: ComplaintStatus.ASSIGNED,
      };

      qr.manager.findOne
        .mockResolvedValueOnce(oldAssignment)
        .mockResolvedValueOnce(complaint)
        .mockResolvedValueOnce(oldAssignment);

      await expect(
        service.reassign(10, { staffProfileId: 2 }, adminUser),
      ).rejects.toThrow(BadRequestException);

      expect(qr.rollbackTransaction).toHaveBeenCalledOnce();
    });
  });

  describe('accept & reject', () => {
    it('should accept an ACTIVE assignment owned by the staff member', async () => {
      const assignment = {
        assignmentId: 10,
        complaintId: 101,
        staffProfileId: 2,
        assignedById: 1,
        status: AssignmentStatus.ACTIVE,
      };
      const complaint = {
        complaintId: 101,
        trackingCode: 'CMP-101',
        reporterId: 50,
        status: ComplaintStatus.ASSIGNED,
      };

      qr.manager.findOne
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce(complaint)
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce({ staffProfileId: 2, userId: 20 });

      const res = await service.accept(10, staffUser);

      expect(assignment.status).toBe(AssignmentStatus.ACCEPTED);
      expect(complaint.status).toBe(ComplaintStatus.IN_PROGRESS);
      expect(qr.commitTransaction).toHaveBeenCalledOnce();
      expect(res.message).toBe('Assignment accepted');
    });

    it('should throw ForbiddenException if another staff tries to accept the assignment', async () => {
      const assignment = {
        assignmentId: 10,
        complaintId: 101,
        staffProfileId: 2,
        status: AssignmentStatus.ACTIVE,
      };
      const complaint = { complaintId: 101, status: ComplaintStatus.ASSIGNED };

      qr.manager.findOne
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce(complaint)
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce({ staffProfileId: 2, userId: 999 });

      await expect(service.accept(10, staffUser)).rejects.toThrow(
        ForbiddenException,
      );
      expect(qr.rollbackTransaction).toHaveBeenCalledOnce();
    });

    it('should reject an ACTIVE assignment and revert complaint to UNDER_REVIEW', async () => {
      const assignment: any = {
        assignmentId: 10,
        complaintId: 101,
        staffProfileId: 2,
        assignedById: 1,
        status: AssignmentStatus.ACTIVE,
      };
      const complaint = {
        complaintId: 101,
        trackingCode: 'CMP-101',
        status: ComplaintStatus.ASSIGNED,
      };

      qr.manager.findOne
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce(complaint)
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce({ staffProfileId: 2, userId: 20 });

      await service.reject(10, { reason: 'Wrong department' }, staffUser);

      expect(assignment.status).toBe(AssignmentStatus.REJECTED);
      expect(assignment.rejectionReason).toBe('Wrong department');
      expect(complaint.status).toBe(ComplaintStatus.UNDER_REVIEW);
      expect(qr.commitTransaction).toHaveBeenCalledOnce();
    });
  });

  describe('progress & resolve', () => {
    it('should record ASSIGNMENT_PROGRESS_UPDATED for successful progress', async () => {
      const assignment: any = {
        assignmentId: 10,
        complaintId: 101,
        staffProfileId: 2,
        assignedById: 1,
        status: AssignmentStatus.ACCEPTED,
      };
      const complaint: any = {
        complaintId: 101,
        trackingCode: 'CMP-101',
        reporterId: 50,
        status: ComplaintStatus.IN_PROGRESS,
      };

      qr.manager.findOne
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce(complaint)
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce({ staffProfileId: 2, userId: 20 });

      await service.progress(
        10,
        { remarks: 'Replacement cable ordered' },
        staffUser,
      );

      expect(historyService.record).toHaveBeenCalledOnce();
      expect(notificationsService.createMany).toHaveBeenCalledOnce();
      expect(auditService.record).toHaveBeenCalledWith(
        expect.objectContaining({
          category: AuditCategory.ASSIGNMENT,
          action: 'ASSIGNMENT_PROGRESS_UPDATED',
          actorId: 20,
          actorRole: Role.STAFF,
          targetType: 'ComplaintAssignment',
          targetId: 10,
          metadata: {
            complaintId: 101,
            remarksLength: 'Replacement cable ordered'.length,
          },
        }),
        qr.manager,
      );
      expect(qr.commitTransaction).toHaveBeenCalledOnce();
    });

    it('should not record progress audit when assignment is not accepted', async () => {
      const assignment: any = {
        assignmentId: 10,
        complaintId: 101,
        staffProfileId: 2,
        status: AssignmentStatus.ACTIVE,
      };
      const complaint: any = {
        complaintId: 101,
        trackingCode: 'CMP-101',
        reporterId: 50,
        status: ComplaintStatus.ASSIGNED,
      };

      qr.manager.findOne
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce(complaint)
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce({ staffProfileId: 2, userId: 20 });

      await expect(
        service.progress(10, { remarks: 'Work started' }, staffUser),
      ).rejects.toThrow(ConflictException);

      expect(auditService.record).not.toHaveBeenCalled();
      expect(qr.rollbackTransaction).toHaveBeenCalledOnce();
      expect(qr.commitTransaction).not.toHaveBeenCalled();
    });

    it('should resolve an ACCEPTED assignment and mark complaint as RESOLVED', async () => {
      const assignment: any = {
        assignmentId: 10,
        complaintId: 101,
        staffProfileId: 2,
        status: AssignmentStatus.ACCEPTED,
      };
      const complaint: any = {
        complaintId: 101,
        trackingCode: 'CMP-101',
        reporterId: 50,
        status: ComplaintStatus.IN_PROGRESS,
      };

      qr.manager.findOne
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce(complaint)
        .mockResolvedValueOnce(assignment)
        .mockResolvedValueOnce({ staffProfileId: 2, userId: 20 });

      await service.resolve(10, { resolutionNote: 'Fixed router' }, staffUser);

      expect(assignment.status).toBe(AssignmentStatus.COMPLETED);
      expect(complaint.status).toBe(ComplaintStatus.RESOLVED);
      expect(qr.commitTransaction).toHaveBeenCalledOnce();
    });
  });

  describe('findMine & findOne', () => {
    it('should throw NotFoundException in findMine if staff profile does not exist', async () => {
      staffRepo.findOne.mockResolvedValue(null);

      await expect(
        service.findMine(20, { page: 1, limit: 10 }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException in findOne when staff views another staff assignment', async () => {
      const qb = {
        innerJoin: vi.fn().mockReturnThis(),
        addSelect: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        getOne: vi.fn().mockResolvedValue({
          assignmentId: 10,
          staffProfile: { userId: 999 },
        }),
      };
      assignmentRepo.createQueryBuilder.mockReturnValue(qb);

      await expect(service.findOne(10, staffUser)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
