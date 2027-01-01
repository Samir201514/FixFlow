import {
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { basename } from 'node:path';
import { Repository } from 'typeorm';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import { ComplaintsService } from '../complaints/complaints.service.js';
import { CreateComplaintAttachmentDto } from './dto/create-complaint-attachment.dto.js';
import { UpdateComplaintAttachmentDto } from './dto/update-complaint-attachment.dto.js';
import { ComplaintAttachment } from './entities/complaint-attachment.entity.js';
import {
  ComplaintAttachmentStorage,
  MAX_IMAGE_FILE_SIZE,
} from './complaint-attachment.storage.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditCategory } from '../common/enums/audit-category.enum.js';

const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@Injectable()
export class ComplaintAttachmentService {
  private readonly logger = new Logger(ComplaintAttachmentService.name);
  private readonly maxFileSize: number;

  constructor(
    @InjectRepository(ComplaintAttachment)
    private readonly attachmentRepo: Repository<ComplaintAttachment>,
    private readonly complaintsService: ComplaintsService,
    private readonly storage: ComplaintAttachmentStorage,
    configService: ConfigService,
    @Optional() private readonly auditService?: AuditService,
  ) {
    this.maxFileSize = Math.min(
      configService.get<number>('MAX_FILE_SIZE') ?? MAX_IMAGE_FILE_SIZE,
      MAX_IMAGE_FILE_SIZE,
    );
  }

  async create(
    user: IAuthUser,
    dto: CreateComplaintAttachmentDto,
  ): Promise<ComplaintAttachment> {
    await this.complaintsService.assertCanView(dto.complaintId, user);
    const attachment = this.attachmentRepo.create({
      complaintId: dto.complaintId,
      uploaderId: user.userId,
      fileName: dto.fileName,
      fileUrl: dto.fileUrl,
      fileType: dto.fileType ?? null,
    });
    const saved = await this.attachmentRepo.save(attachment);
    await this.auditService?.recordSafe({
      category: AuditCategory.COMPLAINT,
      action: 'ATTACHMENT_CREATED',
      actorId: user.userId,
      actorRole: user.role,
      targetType: 'ComplaintAttachment',
      targetId: saved.attachmentId,
      metadata: { complaintId: saved.complaintId, fileName: saved.fileName },
    });
    return saved;
  }

  async uploadImage(
    complaintId: number,
    user: IAuthUser,
    file: Express.Multer.File | undefined,
  ): Promise<ComplaintAttachment> {
    if (!file) {
      throw new BadRequestException(
        'An image file is required in the "file" field',
      );
    }

    try {
      if (file.size > this.maxFileSize) {
        throw new PayloadTooLargeException(
          `Image size must not exceed ${this.maxFileSize} bytes`,
        );
      }

      if (!SUPPORTED_IMAGE_TYPES.has(file.mimetype)) {
        throw new UnsupportedMediaTypeException(
          'Only JPEG, PNG, and WebP images are supported',
        );
      }

      const actualMimeType = await this.storage.detectImageMime(file.filename);
      if (actualMimeType !== file.mimetype) {
        throw new UnsupportedMediaTypeException(
          'The image content does not match its declared file type',
        );
      }

      await this.complaintsService.assertCanView(complaintId, user);

      const attachment = this.attachmentRepo.create({
        complaintId,
        uploaderId: user.userId,
        fileName: this.getSafeOriginalFileName(file.originalname),
        fileUrl: '',
        fileType: actualMimeType,
        storedFileName: file.filename,
        fileSize: file.size,
      });

      return await this.attachmentRepo.manager.transaction(async (manager) => {
        const saved = await manager.save(attachment);
        saved.fileUrl = `/complaint-attachment/${saved.attachmentId}/image`;
        const persisted = await manager.save(saved);
        await this.auditService?.record(
          {
            category: AuditCategory.COMPLAINT,
            action: 'ATTACHMENT_UPLOADED',
            actorId: user.userId,
            actorRole: user.role,
            targetType: 'ComplaintAttachment',
            targetId: persisted.attachmentId,
            metadata: {
              complaintId,
              fileName: persisted.fileName,
              fileType: persisted.fileType,
              fileSize: persisted.fileSize,
            },
          },
          manager,
        );
        return persisted;
      });
    } catch (error: unknown) {
      try {
        await this.storage.remove(file.filename);
      } catch (cleanupError: unknown) {
        const failure = new AggregateError(
          [error, cleanupError],
          'Image upload and temporary file cleanup both failed',
        );
        this.storage.logCleanupFailure(cleanupError);
        throw new InternalServerErrorException(
          'Image upload failed and temporary file cleanup was unsuccessful',
          { cause: failure },
        );
      }
      throw error;
    }
  }

  async findByComplaint(
    complaintId: number,
    user: IAuthUser,
  ): Promise<ComplaintAttachment[]> {
    await this.complaintsService.assertCanView(complaintId, user);
    return this.attachmentRepo.find({
      where: { complaintId },
      order: { uploadedAt: 'DESC' },
    });
  }

  async findOne(
    attachmentId: number,
    user: IAuthUser,
  ): Promise<ComplaintAttachment> {
    const attachment = await this.getAttachment(attachmentId);
    await this.complaintsService.assertCanView(attachment.complaintId, user);
    return attachment;
  }

  async getImage(
    attachmentId: number,
    user: IAuthUser,
  ): Promise<{
    stream: NodeJS.ReadableStream;
    size: number;
    fileType: string;
  }> {
    const attachment = await this.findOne(attachmentId, user);
    if (!attachment.storedFileName || !attachment.fileType) {
      throw new NotFoundException('Attachment image not found');
    }
    if (!SUPPORTED_IMAGE_TYPES.has(attachment.fileType)) {
      throw new NotFoundException('Attachment image not found');
    }

    const image = await this.storage.openImage(attachment.storedFileName);
    return { ...image, fileType: attachment.fileType };
  }

  async update(
    attachmentId: number,
    user: IAuthUser,
    dto: UpdateComplaintAttachmentDto,
  ): Promise<ComplaintAttachment> {
    const attachment = await this.getAttachment(attachmentId);
    const complaint = await this.complaintsService.assertCanView(
      attachment.complaintId,
      user,
    );
    this.assertCanManage(attachment, complaint.reporterId, user);

    if (attachment.storedFileName) {
      if (dto.fileUrl !== undefined && dto.fileUrl !== attachment.fileUrl) {
        throw new BadRequestException(
          'The URL of an uploaded image cannot be changed',
        );
      }
      if (dto.fileType !== undefined && dto.fileType !== attachment.fileType) {
        throw new BadRequestException(
          'The MIME type of an uploaded image cannot be changed',
        );
      }
    }

    Object.assign(attachment, dto);
    const saved = await this.attachmentRepo.save(attachment);
    await this.auditService?.recordSafe({
      category: AuditCategory.COMPLAINT,
      action: 'ATTACHMENT_UPDATED',
      actorId: user.userId,
      actorRole: user.role,
      targetType: 'ComplaintAttachment',
      targetId: saved.attachmentId,
      metadata: { complaintId: saved.complaintId, fileName: saved.fileName },
    });
    return saved;
  }

  async remove(attachmentId: number, user: IAuthUser): Promise<void> {
    const attachment = await this.getAttachment(attachmentId);
    const complaint = await this.complaintsService.assertCanView(
      attachment.complaintId,
      user,
    );
    this.assertCanManage(attachment, complaint.reporterId, user);

    const stagedDeletion = attachment.storedFileName
      ? await this.storage.stageRemoval(attachment.storedFileName)
      : null;

    try {
      await this.attachmentRepo.remove(attachment);
    } catch (error: unknown) {
      if (stagedDeletion && attachment.storedFileName) {
        try {
          await this.storage.restoreRemoval(
            attachment.storedFileName,
            stagedDeletion,
          );
        } catch (restoreError: unknown) {
          const failure = new AggregateError(
            [error, restoreError],
            'Attachment deletion and image restoration both failed',
          );
          this.storage.logCleanupFailure(restoreError);
          this.logger.error(
            'Attachment deletion also failed to restore the image',
            error instanceof Error ? error.stack : undefined,
          );
          throw new InternalServerErrorException(
            'Attachment deletion failed and the image could not be restored',
            { cause: failure },
          );
        }
      }
      throw error;
    }

    if (stagedDeletion) {
      try {
        await this.storage.completeRemoval(stagedDeletion);
      } catch (error) {
        this.logger.error(
          'Attachment metadata was deleted, but its staged image could not be removed',
          error instanceof Error ? error.stack : undefined,
        );
        throw new InternalServerErrorException(
          'Attachment metadata was deleted, but image cleanup failed',
        );
      }
    }

    await this.auditService?.recordSafe({
      category: AuditCategory.COMPLAINT,
      action: 'ATTACHMENT_DELETED',
      actorId: user.userId,
      actorRole: user.role,
      targetType: 'ComplaintAttachment',
      targetId: attachment.attachmentId,
      metadata: {
        complaintId: attachment.complaintId,
        fileName: attachment.fileName,
      },
    });
  }

  private async getAttachment(
    attachmentId: number,
  ): Promise<ComplaintAttachment> {
    const attachment = await this.attachmentRepo.findOne({
      where: { attachmentId },
    });
    if (!attachment) {
      throw new NotFoundException('Attachment not found');
    }
    return attachment;
  }

  private assertCanManage(
    attachment: ComplaintAttachment,
    complaintReporterId: number,
    user: IAuthUser,
  ): void {
    if (
      attachment.uploaderId !== user.userId &&
      complaintReporterId !== user.userId &&
      user.role !== UserRoles.ADMIN
    ) {
      throw new ForbiddenException(
        'You do not have permission to manage this attachment',
      );
    }
  }

  private getSafeOriginalFileName(originalName: string): string {
    const fileName = basename(originalName.replace(/[\\/]/g, '/'))
      .trim()
      .slice(0, 255);
    return fileName || 'image';
  }
}
