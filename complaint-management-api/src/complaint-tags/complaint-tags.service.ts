import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { ComplaintTag } from './entities/complaint-tag.entity.js';
import { CreateComplaintTagDto } from './dto/create-complaint-tag.dto.js';
import { Complaint } from '../complaints/entities/complaint.entity.js';
import { Tag } from '../tag/entities/tag.entity.js';

@Injectable()
export class ComplaintTagService {
    constructor(
        @InjectRepository(ComplaintTag)
        private readonly tagRepo: Repository<ComplaintTag>,
        @InjectRepository(Complaint)
        private readonly complaintRepo: Repository<Complaint>,
        @InjectRepository(Tag)
        private readonly masterTagRepo: Repository<Tag>,
    ) {}

    async addTag(complaintId: number, dto: CreateComplaintTagDto): Promise<ComplaintTag> {
        const complaint = await this.complaintRepo.findOne({ where: { complaintId } });
        if (!complaint) {
            throw new NotFoundException(`Complaint with ID ${complaintId} not found`);
        }

        const cleanName = dto.tagName.trim();
        const existing = await this.tagRepo.findOne({
            where: { complaintId, tagName: cleanName },
        });
        if (existing) {
            throw new ConflictException(`Tag "${cleanName}" is already added to this complaint`);
        }

        const tag = this.tagRepo.create({
            complaintId,
            tagName: cleanName,
        });
        return await this.tagRepo.save(tag);
    }

    async addTags(
        manager: EntityManager,
        complaintId: number,
        tagIds: number[],
        _addedBy?: number,
    ): Promise<ComplaintTag[]> {
        if (!tagIds || tagIds.length === 0) {
            return [];
        }

        const uniqueIds = [...new Set(tagIds)];
        const masterTags = await manager.findBy(Tag, { tagId: In(uniqueIds) });

        if (masterTags.length !== uniqueIds.length) {
            const foundIds = new Set(masterTags.map((t) => t.tagId));
            const missingIds = uniqueIds.filter((id) => !foundIds.has(id));
            throw new BadRequestException(`Invalid tag IDs: ${missingIds.join(', ')}`);
        }

        const entities = masterTags.map((tag) =>
            manager.create(ComplaintTag, {
                complaintId,
                tagName: tag.name,
            }),
        );
        return await manager.save(ComplaintTag, entities);
    }

    async findByComplaint(complaintId: number): Promise<ComplaintTag[]> {
        const complaint = await this.complaintRepo.findOne({ where: { complaintId } });
        if (!complaint) {
            throw new NotFoundException(`Complaint with ID ${complaintId} not found`);
        }

        return await this.tagRepo.find({
            where: { complaintId },
        });
    }

    async removeTag(tagId: number): Promise<void> {
        const result = await this.tagRepo.delete(tagId);
        if (result.affected === 0) {
            throw new NotFoundException(`Tag with ID ${tagId} not found`);
        }
    }
}