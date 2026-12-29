import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComplaintsService } from './complaints.service.js';
import { ComplaintStatus } from './enums/complaint-status.enum.js';
import { Priority } from './enums/priority.enum.js';
import { UserRoles as Role } from '../common/enums/user-roles.enum.js';
import { AssignmentStatus } from '../complaint-assignments/enums/assignment-status.enum.js';

describe('ComplaintsService', () => {
    let service: ComplaintsService;
    let complaintRepo: any;
    let categoryRepo: any;
    let assignmentRepo: any;
    let dataSource: any;
    let tagsService: any;
    let historyService: any;
    let notificationsService: any;
    let qr: any;

    const regularUser: any = { userId: 10, role: Role.USER, email: 'user@test.com' };
    const otherUser: any = { userId: 99, role: Role.USER, email: 'other@test.com' };
    const adminUser: any = { userId: 1, role: Role.ADMIN, email: 'admin@test.com' };
    const staffUser: any = { userId: 20, role: Role.STAFF, email: 'staff@test.com' };

    beforeEach(() => {
        qr = {
            connect: vi.fn(),
            startTransaction: vi.fn(),
            commitTransaction: vi.fn(),
            rollbackTransaction: vi.fn(),
            release: vi.fn(),
            manager: {
                findOne: vi.fn(),
                create: vi.fn((_entity, data) => ({
                    complaintId: 7,
                    createdAt: new Date('2026-12-07T00:00:00.000Z'),
                    ...data,
                })),
                save: vi.fn((data) => Promise.resolve(data)),
            },
        };

        complaintRepo = {
            findOne: vi.fn(),
            save: vi.fn((data) => Promise.resolve(data)),
            softDelete: vi.fn().mockResolvedValue({ affected: 1 }),
            createQueryBuilder: vi.fn(),
        };

        categoryRepo = {
            findOne: vi.fn(),
            manager: {
                findOne: vi.fn(),
            },
        };

        assignmentRepo = {
            count: vi.fn(),
            createQueryBuilder: vi.fn(),
        };

        dataSource = {
            createQueryRunner: vi.fn().mockReturnValue(qr),
        };

        tagsService = {
            addTags: vi.fn().mockResolvedValue([]),
        };

        historyService = {
            record: vi.fn().mockResolvedValue({}),
            findByComplaint: vi.fn().mockResolvedValue([]),
        };

        notificationsService = {
            createMany: vi.fn().mockResolvedValue([]),
        };

        service = new ComplaintsService(
            complaintRepo,
            categoryRepo,
            assignmentRepo,
            dataSource,
            tagsService,
            historyService,
            notificationsService,
        );
    });

    describe('create', () => {
        it('should create complaint, generate tracking code, record history, and attach tags', async () => {
            categoryRepo.findOne.mockResolvedValue({
                categoryId: 1,
                isActive: true,
                defaultPriority: Priority.MEDIUM,
            });

            const res = await service.create(10, {
                title: 'Projector broken',
                description: 'No display output',
                categoryId: 1,
                location: 'Room 305',
                tagIds: [1, 2],
            });

            expect(res.data.trackingCode).toBe('FF-2026-00007');
            expect(res.data.status).toBe(ComplaintStatus.SUBMITTED);
            expect(historyService.record).toHaveBeenCalledOnce();
            expect(tagsService.addTags).toHaveBeenCalledWith(qr.manager, 7, [1, 2], 10);
            expect(qr.commitTransaction).toHaveBeenCalledOnce();
            expect(qr.release).toHaveBeenCalledOnce();
        });

        it('should throw NotFoundException if category is inactive or missing', async () => {
            categoryRepo.findOne.mockResolvedValue({ categoryId: 1, isActive: false });

            await expect(
                service.create(10, {
                    title: 'Test',
                    description: 'Desc',
                    categoryId: 1,
                    location: 'Lab 1',
                }),
            ).rejects.toThrow(NotFoundException);
        });
    });

    describe('assertCanView', () => {
        it('should allow reporter to view their own complaint', async () => {
            const complaint = { complaintId: 5, reporterId: 10 };
            complaintRepo.findOne.mockResolvedValue(complaint);

            const result = await service.assertCanView(5, regularUser);
            expect(result).toEqual(complaint);
        });

        it('should throw ForbiddenException when another regular user tries to view', async () => {
            complaintRepo.findOne.mockResolvedValue({ complaintId: 5, reporterId: 10 });

            await expect(service.assertCanView(5, otherUser)).rejects.toThrow(ForbiddenException);
        });

        it.each([AssignmentStatus.ACTIVE, AssignmentStatus.ACCEPTED])(
            'should allow staff with a %s assignment to view the complaint',
            async (assignmentStatus) => {
            const complaint = { complaintId: 5, reporterId: 10 };
            complaintRepo.findOne.mockResolvedValue(complaint);
            let allowedStatuses: AssignmentStatus[] = [];
            const qb: any = {
                innerJoin: vi.fn().mockReturnThis(),
                where: vi.fn().mockReturnThis(),
                andWhere: vi.fn((_condition, parameters) => {
                    if (parameters?.activeStatuses) {
                        allowedStatuses = parameters.activeStatuses;
                    }
                    return qb;
                }),
                getExists: vi.fn(async () =>
                    allowedStatuses.includes(assignmentStatus),
                ),
            };
            assignmentRepo.createQueryBuilder.mockReturnValue(qb);

            const result = await service.assertCanView(5, staffUser);
            expect(result).toEqual(complaint);
            expect(qb.andWhere).toHaveBeenCalledWith(
                'a.status IN (:...activeStatuses)',
                {
                    activeStatuses: [
                        AssignmentStatus.ACTIVE,
                        AssignmentStatus.ACCEPTED,
                    ],
                },
            );
            },
        );

        it.each([
            AssignmentStatus.REJECTED,
            AssignmentStatus.REASSIGNED,
            AssignmentStatus.COMPLETED,
        ])(
            'should deny staff with a %s assignment access to the complaint',
            async (assignmentStatus) => {
                const complaint = { complaintId: 5, reporterId: 10 };
                complaintRepo.findOne.mockResolvedValue(complaint);
                let allowedStatuses: AssignmentStatus[] = [];
                const qb: any = {
                    innerJoin: vi.fn().mockReturnThis(),
                    where: vi.fn().mockReturnThis(),
                    andWhere: vi.fn((_condition, parameters) => {
                        if (parameters?.activeStatuses) {
                            allowedStatuses = parameters.activeStatuses;
                        }
                        return qb;
                    }),
                    getExists: vi.fn(async () =>
                        allowedStatuses.includes(assignmentStatus),
                    ),
                };
                assignmentRepo.createQueryBuilder.mockReturnValue(qb);

                await expect(
                    service.assertCanView(5, staffUser),
                ).rejects.toThrow(ForbiddenException);
            },
        );

        it('should allow administrators to view complaints without assignment checks', async () => {
            const complaint = { complaintId: 5, reporterId: 10 };
            complaintRepo.findOne.mockResolvedValue(complaint);

            await expect(service.assertCanView(5, adminUser)).resolves.toEqual(
                complaint,
            );
            expect(assignmentRepo.createQueryBuilder).not.toHaveBeenCalled();
        });
    });

    describe('update & remove', () => {
        it('should throw ConflictException if USER tries to edit non-SUBMITTED complaint', async () => {
            complaintRepo.findOne.mockResolvedValue({
                complaintId: 5,
                reporterId: 10,
                status: ComplaintStatus.UNDER_REVIEW,
            });

            await expect(
                service.update(5, { title: 'Updated title' }, regularUser),
            ).rejects.toThrow(ConflictException);
        });

        it('should throw ConflictException when deleting a complaint with active assignment', async () => {
            complaintRepo.findOne.mockResolvedValue({
                complaintId: 5,
                reporterId: 10,
                status: ComplaintStatus.SUBMITTED,
            });
            assignmentRepo.count.mockResolvedValue(1);

            await expect(service.remove(5, regularUser)).rejects.toThrow(ConflictException);
        });

        it('should soft delete complaint when editable and no active assignments exist', async () => {
            complaintRepo.findOne.mockResolvedValue({
                complaintId: 5,
                reporterId: 10,
                status: ComplaintStatus.SUBMITTED,
            });
            assignmentRepo.count.mockResolvedValue(0);

            const res = await service.remove(5, regularUser);
            expect(complaintRepo.softDelete).toHaveBeenCalledWith(5);
            expect(res.message).toBe('Complaint deleted successfully');
        });
    });

    describe('review, confirm & reopen', () => {
        it('should transition SUBMITTED complaint to UNDER_REVIEW on admin review', async () => {
            const complaint = {
                complaintId: 5,
                reporterId: 10,
                trackingCode: 'FF-2026-00005',
                status: ComplaintStatus.SUBMITTED,
                priority: Priority.LOW,
            };
            qr.manager.findOne.mockResolvedValueOnce(complaint);

            const res = await service.review(
                5,
                { priority: Priority.HIGH, remarks: 'Verified' },
                adminUser,
            );

            expect(res.data.status).toBe(ComplaintStatus.UNDER_REVIEW);
            expect(res.data.priority).toBe(Priority.HIGH);
            expect(qr.commitTransaction).toHaveBeenCalledOnce();
        });

        it('should close a RESOLVED complaint when confirmed by reporter', async () => {
            const complaint = {
                complaintId: 5,
                reporterId: 10,
                trackingCode: 'FF-2026-00005',
                status: ComplaintStatus.RESOLVED,
            };
            qr.manager.findOne
                .mockResolvedValueOnce(complaint)
                .mockResolvedValueOnce({ assignedById: 1 });

            const res = await service.confirm(5, regularUser);

            expect(res.data.status).toBe(ComplaintStatus.CLOSED);
            expect(qr.commitTransaction).toHaveBeenCalledOnce();
        });

        it('should reopen a RESOLVED complaint and clear resolvedAt', async () => {
            const complaint = {
                complaintId: 5,
                reporterId: 10,
                trackingCode: 'FF-2026-00005',
                status: ComplaintStatus.RESOLVED,
                resolvedAt: new Date(),
            };
            qr.manager.findOne
                .mockResolvedValueOnce(complaint)
                .mockResolvedValueOnce(null);

            const res = await service.reopen(5, { reason: 'Issue came back' }, regularUser);

            expect(res.data.status).toBe(ComplaintStatus.REOPENED);
            expect(res.data.resolvedAt).toBeNull();
            expect(qr.commitTransaction).toHaveBeenCalledOnce();
        });

        it('should throw ForbiddenException if another user tries to confirm resolution', async () => {
            qr.manager.findOne.mockResolvedValueOnce({
                complaintId: 5,
                reporterId: 10,
                status: ComplaintStatus.RESOLVED,
            });

            await expect(service.confirm(5, otherUser)).rejects.toThrow(ForbiddenException);
            expect(qr.rollbackTransaction).toHaveBeenCalledOnce();
        });
    });

    describe('findAll date validation', () => {
        it('should throw BadRequestException if from date is after to date', async () => {
            const qb = {
                innerJoin: vi.fn().mockReturnThis(),
                addSelect: vi.fn().mockReturnThis(),
                andWhere: vi.fn().mockReturnThis(),
            };
            complaintRepo.createQueryBuilder.mockReturnValue(qb);

            await expect(
                service.findAll({
                    page: 1,
                    limit: 10,
                    from: '2026-12-10',
                    to: '2026-12-01',
                }),
            ).rejects.toThrow(BadRequestException);
        });
    });
});