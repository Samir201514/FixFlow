import { beforeEach, describe, expect, it, vi } from 'vitest';

const fileSystem = vi.hoisted(() => ({
  copyFile: vi.fn(),
  lstat: vi.fn(),
  rename: vi.fn(),
  rm: vi.fn(),
}));

vi.mock('node:fs/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs/promises')>()),
  ...fileSystem,
}));

import type { ConfigService } from '@nestjs/config';
import { ComplaintAttachmentStorage } from './complaint-attachment.storage.js';

const STORED_NAME = 'a4d64f82-997c-4c79-8f32-01d02bb2a281';
const DELETION_ID = 'b31c9c84-99b7-4a1b-8b2f-92d704911462';

describe('ComplaintAttachmentStorage restoration', () => {
  let storage: ComplaintAttachmentStorage;

  beforeEach(() => {
    vi.resetAllMocks();
    storage = new ComplaintAttachmentStorage({
      get: vi.fn().mockReturnValue('C:\\fixflow-test-uploads'),
    } as unknown as ConfigService);
  });

  it('copies the staged image back when the rename-based restoration fails', async () => {
    const renameError = new Error('Temporary rename failure');
    const missingFileError = Object.assign(new Error('File not found'), {
      code: 'ENOENT',
    });
    fileSystem.rename.mockRejectedValue(renameError);
    fileSystem.lstat.mockRejectedValue(missingFileError);
    fileSystem.copyFile.mockResolvedValue(undefined);
    fileSystem.rm.mockResolvedValue(undefined);

    await expect(
      storage.restoreRemoval(STORED_NAME, DELETION_ID),
    ).resolves.toBeUndefined();

    expect(fileSystem.copyFile).toHaveBeenCalledWith(
      'C:\\fixflow-test-uploads\\.deleting-b31c9c84-99b7-4a1b-8b2f-92d704911462',
      'C:\\fixflow-test-uploads\\a4d64f82-997c-4c79-8f32-01d02bb2a281',
      expect.any(Number),
    );
    expect(fileSystem.rm).toHaveBeenCalledOnce();
  });

  it('reports restoration failure when the fallback copy also fails', async () => {
    fileSystem.rename.mockRejectedValue(new Error('Rename failed'));
    fileSystem.lstat.mockRejectedValue(
      Object.assign(new Error('File not found'), { code: 'ENOENT' }),
    );
    fileSystem.copyFile.mockRejectedValue(new Error('Copy failed'));

    await expect(
      storage.restoreRemoval(STORED_NAME, DELETION_ID),
    ).rejects.toBeInstanceOf(AggregateError);
  });
});
