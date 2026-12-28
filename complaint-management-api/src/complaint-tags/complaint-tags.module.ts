import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ComplaintTagService } from './complaint-tags.service.js';
import { ComplaintTag } from './entities/complaint-tag.entity.js';
import { ComplaintTagController } from './complaint-tags.controller.js';
import { Complaint } from '../complaints/entities/complaint.entity.js';
import { Tag } from '../tag/entities/tag.entity.js';

@Module({
    imports: [TypeOrmModule.forFeature([ComplaintTag, Complaint, Tag])],
    controllers: [ComplaintTagController],
    providers: [ComplaintTagService],
    exports: [ComplaintTagService],
})
export class ComplaintTagModule {}