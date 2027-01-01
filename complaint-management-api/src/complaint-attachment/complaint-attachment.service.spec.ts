import {
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EntityManager, Repository } from 'typeorm';
import type { ConfigService } from '@nestjs/config';
import { UserRoles } from '../common/enums/user-roles.enum.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';
import { ComplaintsService } from '../complaints/complaints.service.js';
import { deflateSync } from 'node:zlib';
import { ComplaintAttachmentService } from './complaint-attachment.service.js';
import {
  detectImageMimeFromImageData,
  detectImageMimeFromSignature,
  MAX_IMAGE_FILE_SIZE,
} from './complaint-attachment.storage.js';
import type { ComplaintAttachmentStorage } from './complaint-attachment.storage.js';
import type { ComplaintAttachment } from './entities/complaint-attachment.entity.js';
import { AuditCategory } from '../common/enums/audit-category.enum.js';

const STORED_NAME = 'a4d64f82-997c-4c79-8f32-01d02bb2a281';

const minimalJpeg = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x0b,
  0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xda, 0x00,
  0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x00, 0xff, 0xd9,
]);
function pngCrc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const chunk = Buffer.alloc(typeAndData.length + 8);
  chunk.writeUInt32BE(data.length, 0);
  typeAndData.copy(chunk, 4);
  chunk.writeUInt32BE(pngCrc32(typeAndData), typeAndData.length + 4);
  return chunk;
}

const minimalPng = (() => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(Buffer.from([0, 0xff, 0, 0, 0xff]))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
})();
const minimalWebp = (() => {
  const imageChunk = Buffer.alloc(14);
  imageChunk.write('VP8L', 0, 'ascii');
  imageChunk.writeUInt32LE(5, 4);
  imageChunk[8] = 0x2f;
  const image = Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.alloc(4),
    Buffer.from('WEBP'),
    imageChunk,
  ]);
  image.writeUInt32LE(image.length - 8, 4);
  return image;
})();

describe('ComplaintAttachmentService', () => {
  let service: ComplaintAttachmentService;
  let attachmentRepo: {
    create: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    find: ReturnType<typeof vi.fn>;
    findOne: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    manager: { transaction: ReturnType<typeof vi.fn> };
  };
  let manager: { save: ReturnType<typeof vi.fn> };
  let complaintsService: { assertCanView: ReturnType<typeof vi.fn> };
  let storage: {
    detectImageMime: ReturnType<typeof vi.fn>;
    openImage: ReturnType<typeof vi.fn>;
    remove: ReturnType<typeof vi.fn>;
    stageRemoval: ReturnType<typeof vi.fn>;
    restoreRemoval: ReturnType<typeof vi.fn>;
    completeRemoval: ReturnType<typeof vi.fn>;
    logCleanupFailure: ReturnType<typeof vi.fn>;
  };
  let auditService: {
    record: ReturnType<typeof vi.fn>;
    recordSafe: ReturnType<typeof vi.fn>;
  };
  const uploader: IAuthUser = {
    userId: 10,
    email: 'uploader@example.test',
    role: UserRoles.USER,
  };
  const imageFile = (overrides: Partial<Express.Multer.File> = {}) =>
    ({
      originalname: 'evidence.png',
      filename: STORED_NAME,
      mimetype: 'image/png',
      size: 1024,
      ...overrides,
    }) as Express.Multer.File;

  beforeEach(() => {
    manager = {
      save: vi.fn(async (entity: Record<string, unknown>) => {
        if (typeof entity.attachmentId !== 'number') {
          entity.attachmentId = 42;
        }
        return entity;
      }),
    };
    attachmentRepo = {
      create: vi.fn((entity) => entity),
      save: vi.fn(),
      find: vi.fn(),
      findOne: vi.fn(),
      remove: vi.fn(),
      manager: {
        transaction: vi.fn(
          async (
            callback: (transactionManager: EntityManager) => Promise<unknown>,
          ) => callback(manager as unknown as EntityManager),
        ),
      },
    };
    complaintsService = {
      assertCanView: vi.fn().mockResolvedValue({
        complaintId: 7,
        reporterId: 10,
      }),
    };
    storage = {
      detectImageMime: vi.fn().mockResolvedValue('image/png'),
      openImage: vi.fn(),
      remove: vi.fn().mockResolvedValue(undefined),
      stageRemoval: vi
        .fn()
        .mockResolvedValue('b31c9c84-99b7-4a1b-8b2f-92d704911462'),
      restoreRemoval: vi.fn().mockResolvedValue(undefined),
      completeRemoval: vi.fn().mockResolvedValue(undefined),
      logCleanupFailure: vi.fn(),
    };
    auditService = {
      record: vi.fn().mockResolvedValue({}),
      recordSafe: vi.fn().mockResolvedValue(undefined),
    };
    const configService = {
      get: vi.fn().mockReturnValue(MAX_IMAGE_FILE_SIZE),
    };
    service = new ComplaintAttachmentService(
      attachmentRepo as unknown as Repository<ComplaintAttachment>,
      complaintsService as unknown as ComplaintsService,
      storage as unknown as ComplaintAttachmentStorage,
      configService as unknown as ConfigService,
      auditService as never,
    );
  });

  it('creates metadata for an authorized complaint', async () => {
    const attachment = { attachmentId: 1, complaintId: 7 };
    attachmentRepo.create.mockReturnValue(attachment);
    attachmentRepo.save.mockResolvedValue(attachment);

    await expect(
      service.create(uploader, {
        complaintId: 7,
        fileName: 'evidence.png',
        fileUrl: 'https://example.test/evidence.png',
      }),
    ).resolves.toEqual(attachment);
    expect(complaintsService.assertCanView).toHaveBeenCalledWith(7, uploader);
  });

  it('rejects a missing file', async () => {
    await expect(service.uploadImage(7, uploader, undefined)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects unsupported image MIME types and cleans up the stored file', async () => {
    await expect(
      service.uploadImage(7, uploader, imageFile({ mimetype: 'image/gif' })),
    ).rejects.toThrow(UnsupportedMediaTypeException);
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
  });

  it('cleans up an uploaded file rejected by structural image validation', async () => {
    const invalidImage = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    storage.detectImageMime.mockImplementation(async () => {
      if (!detectImageMimeFromImageData(invalidImage)) {
        throw new UnsupportedMediaTypeException('Malformed image');
      }
      return 'image/png';
    });

    await expect(
      service.uploadImage(7, uploader, imageFile()),
    ).rejects.toThrow(UnsupportedMediaTypeException);
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
    expect(attachmentRepo.manager.transaction).not.toHaveBeenCalled();
  });

  it('rejects an oversized image and cleans up the stored file', async () => {
    await expect(
      service.uploadImage(
        7,
        uploader,
        imageFile({ size: MAX_IMAGE_FILE_SIZE + 1 }),
      ),
    ).rejects.toThrow(PayloadTooLargeException);
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
  });

  it('rejects image content that does not match the client MIME type', async () => {
    storage.detectImageMime.mockResolvedValue('image/jpeg');

    await expect(service.uploadImage(7, uploader, imageFile())).rejects.toThrow(
      UnsupportedMediaTypeException,
    );
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
  });

  it('recognizes JPEG, PNG, and WebP signatures', () => {
    expect(
      detectImageMimeFromSignature(Buffer.from([0xff, 0xd8, 0xff, 0x00])),
    ).toBe('image/jpeg');
    expect(
      detectImageMimeFromSignature(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe('image/png');
    expect(
      detectImageMimeFromSignature(Buffer.from('RIFF0000WEBP', 'ascii')),
    ).toBe('image/webp');
    expect(
      detectImageMimeFromSignature(Buffer.from('not an image')),
    ).toBeNull();
  });

  it('validates complete JPEG, PNG, and WebP structures', () => {
    expect(detectImageMimeFromImageData(minimalJpeg)).toBe('image/jpeg');
    expect(detectImageMimeFromImageData(minimalPng)).toBe('image/png');
    expect(detectImageMimeFromImageData(minimalWebp)).toBe('image/webp');
  });

  it('rejects image data with a valid signature but no complete image structure', () => {
    expect(
      detectImageMimeFromImageData(
        Buffer.from([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
          0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
        ]),
      ),
    ).toBeNull();
    expect(
      detectImageMimeFromImageData(
        Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
      ),
    ).toBeNull();
    expect(
      detectImageMimeFromImageData(
        Buffer.from('RIFF0000WEBP', 'ascii'),
      ),
    ).toBeNull();
  });

  it('stores the image and metadata after validating complaint access', async () => {
    const result = await service.uploadImage(
      7,
      uploader,
      imageFile({ originalname: '..\\private\\evidence.png' }),
    );

    expect(complaintsService.assertCanView).toHaveBeenCalledWith(7, uploader);
    expect(attachmentRepo.manager.transaction).toHaveBeenCalledOnce();
    expect(manager.save).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({
      complaintId: 7,
      uploaderId: 10,
      fileName: 'evidence.png',
      fileUrl: '/complaint-attachment/42/image',
      fileType: 'image/png',
      storedFileName: STORED_NAME,
      fileSize: 1024,
    });
    expect(storage.remove).not.toHaveBeenCalled();
  });

  it('records ATTACHMENT_UPLOADED with safe metadata after a successful upload', async () => {
    await service.uploadImage(7, uploader, imageFile());

    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        category: AuditCategory.COMPLAINT,
        action: 'ATTACHMENT_UPLOADED',
        actorId: uploader.userId,
        actorRole: uploader.role,
        targetType: 'ComplaintAttachment',
        targetId: 42,
        metadata: {
          complaintId: 7,
          fileName: 'evidence.png',
          fileType: 'image/png',
          fileSize: 1024,
        },
      }),
      expect.anything(),
    );
  });

  it('does not record ATTACHMENT_UPLOADED when complaint access fails', async () => {
    complaintsService.assertCanView.mockRejectedValue(
      new ForbiddenException('You do not have access to this complaint'),
    );

    await expect(
      service.uploadImage(7, uploader, imageFile()),
    ).rejects.toThrow(ForbiddenException);

    expect(auditService.record).not.toHaveBeenCalled();
  });

  it('cleans up the uploaded file when the complaint does not exist', async () => {
    complaintsService.assertCanView.mockRejectedValue(
      new NotFoundException('Complaint not found'),
    );

    await expect(
      service.uploadImage(999, uploader, imageFile()),
    ).rejects.toThrow(NotFoundException);
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
    expect(attachmentRepo.manager.transaction).not.toHaveBeenCalled();
  });

  it('cleans up the uploaded file when the user cannot access the complaint', async () => {
    complaintsService.assertCanView.mockRejectedValue(
      new ForbiddenException('You do not have access to this complaint'),
    );

    await expect(
      service.uploadImage(7, { ...uploader, userId: 99 }, imageFile()),
    ).rejects.toThrow(ForbiddenException);
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
  });

  it('cleans up the uploaded file when the database transaction fails', async () => {
    attachmentRepo.manager.transaction.mockRejectedValue(
      new Error('Database unavailable'),
    );

    await expect(service.uploadImage(7, uploader, imageFile())).rejects.toThrow(
      'Database unavailable',
    );
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
  });

  it('reports cleanup failure when an invalid upload cannot be removed', async () => {
    storage.detectImageMime.mockRejectedValue(
      new UnsupportedMediaTypeException('Malformed image'),
    );
    storage.remove.mockRejectedValue(new Error('Disk unavailable'));

    await expect(
      service.uploadImage(7, uploader, imageFile()),
    ).rejects.toThrow(InternalServerErrorException);
    expect(storage.remove).toHaveBeenCalledWith(STORED_NAME);
    expect(storage.logCleanupFailure).toHaveBeenCalledOnce();
    expect(attachmentRepo.manager.transaction).not.toHaveBeenCalled();
  });

  it('returns an image stream for an authorized complaint member', async () => {
    const attachment = {
      attachmentId: 42,
      complaintId: 7,
      storedFileName: STORED_NAME,
      fileType: 'image/png',
    };
    attachmentRepo.findOne.mockResolvedValue(attachment);
    const imageStream = {};
    storage.openImage.mockResolvedValue({ stream: imageStream, size: 1024 });

    await expect(service.getImage(42, uploader)).resolves.toEqual({
      stream: imageStream,
      size: 1024,
      fileType: 'image/png',
    });
    expect(complaintsService.assertCanView).toHaveBeenCalledWith(7, uploader);
  });

  it('returns not found when the stored image is missing', async () => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
      storedFileName: STORED_NAME,
      fileType: 'image/png',
    });
    storage.openImage.mockRejectedValue(
      new NotFoundException('Attachment image not found'),
    );

    await expect(service.getImage(42, uploader)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects attachment access when complaint access is denied', async () => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
    });
    complaintsService.assertCanView.mockRejectedValue(
      new ForbiddenException('You do not have access to this complaint'),
    );

    await expect(
      service.findOne(42, { ...uploader, userId: 99 }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows changing the display name of an uploaded image', async () => {
    const attachment = {
      attachmentId: 42,
      complaintId: 7,
      uploaderId: uploader.userId,
      fileName: 'evidence.png',
      fileUrl: '/complaint-attachment/42/image',
      fileType: 'image/png',
      storedFileName: STORED_NAME,
    };
    attachmentRepo.findOne.mockResolvedValue(attachment);
    attachmentRepo.save.mockImplementation(async (updated) => updated);

    await expect(
      service.update(42, uploader, { fileName: 'renamed-evidence.png' }),
    ).resolves.toMatchObject({
      fileName: 'renamed-evidence.png',
      fileUrl: '/complaint-attachment/42/image',
      fileType: 'image/png',
      storedFileName: STORED_NAME,
    });
  });

  it('preserves metadata-only URL and MIME type updates', async () => {
    const attachment = {
      attachmentId: 42,
      complaintId: 7,
      uploaderId: uploader.userId,
      fileName: 'evidence.png',
      fileUrl: 'https://files.example.test/old.png',
      fileType: 'image/png',
      storedFileName: null,
    };
    attachmentRepo.findOne.mockResolvedValue(attachment);
    attachmentRepo.save.mockImplementation(async (updated) => updated);

    await expect(
      service.update(42, uploader, {
        fileName: 'renamed-evidence.png',
        fileUrl: 'https://files.example.test/new.png',
        fileType: 'image/jpeg',
      }),
    ).resolves.toMatchObject({
      fileName: 'renamed-evidence.png',
      fileUrl: 'https://files.example.test/new.png',
      fileType: 'image/jpeg',
    });
  });

  it.each([
    {
      fileUrl: 'https://other.example/evidence.png',
    },
    {
      fileType: 'image/jpeg',
    },
    {
      fileType: null,
    },
  ])('rejects uploaded-image file metadata changes: %o', async (changes) => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
      uploaderId: uploader.userId,
      fileName: 'evidence.png',
      fileUrl: '/complaint-attachment/42/image',
      fileType: 'image/png',
      storedFileName: STORED_NAME,
    });

    await expect(service.update(42, uploader, changes)).rejects.toThrow(
      BadRequestException,
    );
    expect(attachmentRepo.save).not.toHaveBeenCalled();
  });

  it('does not allow assigned staff to delete another uploader’s attachment', async () => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
      uploaderId: 10,
    });
    complaintsService.assertCanView.mockResolvedValue({
      complaintId: 7,
      reporterId: 10,
    });

    await expect(
      service.remove(42, {
        userId: 20,
        email: 'staff@example.test',
        role: UserRoles.STAFF,
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(storage.stageRemoval).not.toHaveBeenCalled();
    expect(attachmentRepo.remove).not.toHaveBeenCalled();
  });

  it('deletes an authorized attachment and its stored image', async () => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
      uploaderId: 10,
      storedFileName: STORED_NAME,
    });

    await expect(service.remove(42, uploader)).resolves.toBeUndefined();
    expect(storage.stageRemoval).toHaveBeenCalledWith(STORED_NAME);
    expect(attachmentRepo.remove).toHaveBeenCalledOnce();
    expect(storage.completeRemoval).toHaveBeenCalledOnce();
  });

  it('restores the image when attachment deletion fails in the database', async () => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
      uploaderId: 10,
      storedFileName: STORED_NAME,
    });
    attachmentRepo.remove.mockRejectedValue(new Error('Database unavailable'));

    await expect(service.remove(42, uploader)).rejects.toThrow(
      'Database unavailable',
    );
    expect(storage.restoreRemoval).toHaveBeenCalledWith(
      STORED_NAME,
      'b31c9c84-99b7-4a1b-8b2f-92d704911462',
    );
    expect(storage.completeRemoval).not.toHaveBeenCalled();
  });

  it('reports a database deletion failure when image restoration also fails', async () => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
      uploaderId: uploader.userId,
      storedFileName: STORED_NAME,
    });
    attachmentRepo.remove.mockRejectedValue(new Error('Database unavailable'));
    storage.restoreRemoval.mockRejectedValue(new Error('Disk unavailable'));
    const loggerError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    try {
      await expect(service.remove(42, uploader)).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(storage.restoreRemoval).toHaveBeenCalledOnce();
      expect(storage.logCleanupFailure).toHaveBeenCalledOnce();
      expect(loggerError).toHaveBeenCalledOnce();
    } finally {
      loggerError.mockRestore();
    }
  });

  it('reports failure when staged file cleanup fails after metadata deletion', async () => {
    attachmentRepo.findOne.mockResolvedValue({
      attachmentId: 42,
      complaintId: 7,
      uploaderId: uploader.userId,
      storedFileName: STORED_NAME,
    });
    storage.completeRemoval.mockRejectedValue(new Error('Disk unavailable'));
    const loggerError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    try {
      await expect(service.remove(42, uploader)).rejects.toThrow(
        InternalServerErrorException,
      );
      expect(attachmentRepo.remove).toHaveBeenCalledOnce();
      expect(storage.completeRemoval).toHaveBeenCalledOnce();
      expect(loggerError).toHaveBeenCalledOnce();
    } finally {
      loggerError.mockRestore();
    }
  });
});
