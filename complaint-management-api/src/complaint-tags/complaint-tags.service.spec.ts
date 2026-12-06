import {
    BadRequestException,
    ConflictException,
    NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ComplaintTagService } from './complaint-tags.service.js';
import { ComplaintTag } from './entities/complaint-tag.entity.js';
import { Tag } from '../tag/entities/tag.entity.js';

describe('ComplaintTagService', () => {
    let service: ComplaintTagService;
    let tagRepo: any;
    let complaintRepo: any;
    let masterTagRepo: any;

    beforeEach(() => {
        tagRepo = {
            findOne: vi.fn(),
            find: vi.fn(),
            create: vi.fn(),
            save: vi.fn(),
            delete: vi.fn(),
        };
        complaintRepo = {
            findOne: vi.fn(),
        };
        masterTagRepo = {
            findBy: vi.fn(),
        };

        service = new ComplaintTagService(tagRepo, complaintRepo, masterTagRepo);
    });

    describe('addTag', () => {
        it('should add a tag when complaint exists and tag is unique', async () => {
            complaintRepo.findOne.mockResolvedValue({ complaintId: 1 });
            tagRepo.findOne.mockResolvedValue(null);
            const createdTag = { tagId: 10, complaintId: 1, tagName: 'Network' };
            tagRepo.create.mockReturnValue(createdTag);
            tagRepo.save.mockResolvedValue(createdTag);

            const result = await service.addTag(1, { tagName: '  Network  ' });

            expect(tagRepo.create).toHaveBeenCalledWith({
                complaintId: 1,
                tagName: 'Network',
            });
            expect(result).toEqual(createdTag);
        });

        it('should throw NotFoundException if complaint does not exist', async () => {
            complaintRepo.findOne.mockResolvedValue(null);

            await expect(service.addTag(999, { tagName: 'Network' })).rejects.toThrow(
                NotFoundException,
            );
        });

        it('should throw ConflictException if tag already exists on complaint', async () => {
            complaintRepo.findOne.mockResolvedValue({ complaintId: 1 });
            tagRepo.findOne.mockResolvedValue({ tagId: 5, complaintId: 1, tagName: 'Network' });

            await expect(service.addTag(1, { tagName: 'Network' })).rejects.toThrow(
                ConflictException,
            );
        });
    });

    describe('addTags', () => {
        it('should resolve tagIds to actual Tag names and save via manager', async () => {
            const mockManager: any = {
                findBy: vi.fn().mockResolvedValue([
                    { tagId: 1, name: 'Network' },
                    { tagId: 2, name: 'Hardware' },
                ]),
                create: vi.fn((_entity, data) => data),
                save: vi.fn().mockImplementation((_entity, items) => Promise.resolve(items)),
            };

            const result = await service.addTags(mockManager, 5, [1, 2]);

            expect(mockManager.findBy).toHaveBeenCalledWith(Tag, expect.anything());
            expect(result).toEqual([
                { complaintId: 5, tagName: 'Network' },
                { complaintId: 5, tagName: 'Hardware' },
            ]);
        });

        it('should throw BadRequestException if any tagId is invalid', async () => {
            const mockManager: any = {
                findBy: vi.fn().mockResolvedValue([{ tagId: 1, name: 'Network' }]),
            };

            await expect(service.addTags(mockManager, 5, [1, 99])).rejects.toThrow(
                BadRequestException,
            );
        });

        it('should return empty array when tagIds is empty', async () => {
            const mockManager: any = {};
            const result = await service.addTags(mockManager, 5, []);
            expect(result).toEqual([]);
        });
    });

    describe('findByComplaint', () => {
        it('should return tags for an existing complaint', async () => {
            complaintRepo.findOne.mockResolvedValue({ complaintId: 1 });
            const tags = [{ tagId: 1, complaintId: 1, tagName: 'Network' }];
            tagRepo.find.mockResolvedValue(tags);

            const result = await service.findByComplaint(1);
            expect(result).toEqual(tags);
        });

        it('should throw NotFoundException if complaint does not exist', async () => {
            complaintRepo.findOne.mockResolvedValue(null);

            await expect(service.findByComplaint(404)).rejects.toThrow(NotFoundException);
        });
    });

    describe('removeTag', () => {
        it('should delete tag when found', async () => {
            tagRepo.delete.mockResolvedValue({ affected: 1 });

            await expect(service.removeTag(10)).resolves.toBeUndefined();
        });

        it('should throw NotFoundException when tag does not exist', async () => {
            tagRepo.delete.mockResolvedValue({ affected: 0 });

            await expect(service.removeTag(999)).rejects.toThrow(NotFoundException);
        });
    });
});