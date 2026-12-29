import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComplaintHistoryService } from './complaint-history.service.js';
import { ComplaintHistory } from './entities/complaint-history.entity.js';
import { ComplaintStatus } from '../complaints/enums/complaint-status.enum.js';

describe('ComplaintHistoryService', () => {
    let service: ComplaintHistoryService;
    let historyRepo: any;
    let qbMock: any;

    beforeEach(() => {
        qbMock = {
            innerJoin: vi.fn().mockReturnThis(),
            addSelect: vi.fn().mockReturnThis(),
            where: vi.fn().mockReturnThis(),
            orderBy: vi.fn().mockReturnThis(),
            addOrderBy: vi.fn().mockReturnThis(),
            getMany: vi.fn(),
        };

        historyRepo = {
            createQueryBuilder: vi.fn().mockReturnValue(qbMock),
        };

        service = new ComplaintHistoryService(historyRepo);
    });

    describe('record', () => {
        it('should create and save a history record using the transaction manager', async () => {
            const txRepo = {
                create: vi.fn((data) => data),
                save: vi.fn((entity) => Promise.resolve({ historyId: 1, ...entity })),
            };
            const mockManager: any = {
                getRepository: vi.fn().mockReturnValue(txRepo),
            };

            const payload = {
                complaintId: 10,
                changedById: 3,
                oldStatus: null,
                newStatus: ComplaintStatus.IN_PROGRESS,
                remarks: 'Investigation started',
            };

            const result = await service.record(mockManager, payload);

            expect(mockManager.getRepository).toHaveBeenCalledWith(ComplaintHistory);
            expect(txRepo.create).toHaveBeenCalledWith(payload);
            expect(txRepo.save).toHaveBeenCalledWith(payload);
            expect(result).toEqual({ historyId: 1, ...payload });
        });
    });

    describe('findByComplaint', () => {
        it('should return formatted chronological history entries for a complaint', async () => {
            const changedAt = new Date('2026-12-07T00:00:00.000Z');
            qbMock.getMany.mockResolvedValue([
                {
                    historyId: 1,
                    oldStatus: null,
                    newStatus: ComplaintStatus.IN_PROGRESS,
                    remarks: 'Complaint submitted',
                    changedAt,
                    changedBy: {
                        userId: 5,
                        name: 'Rahat',
                        role: 'USER',
                    },
                },
            ]);

            const result = await service.findByComplaint(10);

            expect(qbMock.where).toHaveBeenCalledWith('h.complaintId = :complaintId', {
                complaintId: 10,
            });
            expect(qbMock.orderBy).toHaveBeenCalledWith('h.changedAt', 'ASC');
            expect(qbMock.addOrderBy).toHaveBeenCalledWith('h.historyId', 'ASC');
            expect(result).toEqual([
                {
                    historyId: 1,
                    oldStatus: null,
                    newStatus: ComplaintStatus.IN_PROGRESS,
                    remarks: 'Complaint submitted',
                    changedAt,
                    changedBy: {
                        userId: 5,
                        name: 'Rahat',
                        role: 'USER',
                    },
                },
            ]);
        });

        it('should return an empty array if no history exists', async () => {
            qbMock.getMany.mockResolvedValue([]);

            const result = await service.findByComplaint(999);

            expect(result).toEqual([]);
        });
    });
});