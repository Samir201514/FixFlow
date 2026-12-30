import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { CreateComplaintAttachmentDto } from './create-complaint-attachment.dto.js';
import { UpdateComplaintAttachmentDto } from './update-complaint-attachment.dto.js';

describe('Complaint attachment DTO validation', () => {
  const createDto = (fileUrl: string) =>
    plainToInstance(CreateComplaintAttachmentDto, {
      complaintId: 7,
      fileName: 'evidence.png',
      fileUrl,
    });

  it.each([
    'https://files.example.test/evidence.png',
    'http://files.example.test/evidence.png',
    '/uploads/evidence.png',
    'uploads/evidence.png',
    '../files/evidence.png',
  ])('accepts supported metadata URL %s', async (fileUrl) => {
    await expect(validate(createDto(fileUrl))).resolves.toHaveLength(0);
  });

  it.each([
    'javascript:alert(1)',
    'data:image/png;base64,abc',
    'file:///private/evidence.png',
    'ftp://files.example.test/evidence.png',
    '//files.example.test/evidence.png',
    'https://user:password@files.example.test/evidence.png',
  ])('rejects unsafe metadata URL %s', async (fileUrl) => {
    const errors = await validate(createDto(fileUrl));

    expect(errors.map(({ property }) => property)).toContain('fileUrl');
  });

  it('allows partial updates but rejects null required fields', async () => {
    await expect(
      validate(plainToInstance(UpdateComplaintAttachmentDto, {})),
    ).resolves.toHaveLength(0);

    const errors = await validate(
      plainToInstance(UpdateComplaintAttachmentDto, {
        fileName: null,
        fileUrl: null,
      }),
    );

    expect(errors.map(({ property }) => property)).toEqual(
      expect.arrayContaining(['fileName', 'fileUrl']),
    );
  });

  it('rejects attempts to update complaint or storage ownership fields', async () => {
    const errors = await validate(
      plainToInstance(UpdateComplaintAttachmentDto, {
        attachmentId: 99,
        complaintId: 12,
        uploaderId: 12,
        storedFileName: 'client-selected-name',
        fileSize: 1,
      }),
      { whitelist: true, forbidNonWhitelisted: true },
    );

    expect(errors.map(({ property }) => property)).toEqual(
      expect.arrayContaining([
        'attachmentId',
        'complaintId',
        'uploaderId',
        'storedFileName',
        'fileSize',
      ]),
    );
  });
});
