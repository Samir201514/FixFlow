import {
  Injectable,
  Logger,
  NotFoundException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { imageSize } from 'image-size';
import { diskStorage } from 'multer';
import { constants, createReadStream } from 'node:fs';
import { copyFile, mkdir, readFile, lstat, rename, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { ReadStream } from 'node:fs';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface.js';

export const MAX_IMAGE_FILE_SIZE = 5 * 1024 * 1024;

const MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const PNG_CRC_TABLE = new Uint32Array(256).map((_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});
const STORED_FILE_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DELETION_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type SupportedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

export function resolveAttachmentUploadDirectory(
  uploadDirectory: string,
): string {
  return resolve(uploadDirectory);
}

export function createAttachmentMulterOptions(
  uploadDirectory: string,
  configuredMaxFileSize: number,
): MulterOptions {
  const destination = resolveAttachmentUploadDirectory(uploadDirectory);

  return {
    storage: diskStorage({
      destination: (_request, _file, callback) => {
        void mkdir(destination, { recursive: true }).then(
          () => callback(null, destination),
          (error: unknown) =>
            callback(
              error instanceof Error
                ? error
                : new Error('Unable to prepare image storage'),
              destination,
            ),
        );
      },
      filename: (_request, _file, callback) => callback(null, randomUUID()),
    }),
    limits: {
      fileSize: Math.min(configuredMaxFileSize, MAX_IMAGE_FILE_SIZE),
      files: 1,
    },
    fileFilter: (_request, file, callback) => {
      if (!MIME_TYPES.has(file.mimetype)) {
        callback(
          new UnsupportedMediaTypeException(
            'Only JPEG, PNG, and WebP images are supported',
          ),
          false,
        );
        return;
      }

      callback(null, true);
    },
  };
}

export function detectImageMimeFromSignature(
  signature: Buffer,
): SupportedImageMime | null {
  if (
    signature.length >= 3 &&
    signature[0] === 0xff &&
    signature[1] === 0xd8 &&
    signature[2] === 0xff
  ) {
    return 'image/jpeg';
  }

  if (
    signature.length >= 8 &&
    signature
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return 'image/png';
  }

  if (
    signature.length >= 12 &&
    signature.toString('ascii', 0, 4) === 'RIFF' &&
    signature.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

function pngCrc32(buffer: Buffer, start: number, end: number): number {
  let crc = 0xffffffff;
  for (let index = start; index < end; index += 1) {
    crc = PNG_CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function hasCompletePngChunks(buffer: Buffer): boolean {
  if (
    buffer.length < PNG_SIGNATURE.length ||
    !buffer.subarray(0, 8).equals(PNG_SIGNATURE)
  ) {
    return false;
  }

  let offset = 8;
  let hasHeader = false;
  let hasImageData = false;

  while (offset + 12 <= buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const dataEnd = offset + 8 + chunkLength;
    const chunkEnd = dataEnd + 4;
    if (chunkEnd > buffer.length) {
      return false;
    }

    const chunkType = buffer.toString('ascii', offset + 4, offset + 8);
    if (!hasHeader) {
      if (chunkType !== 'IHDR' || chunkLength !== 13) {
        return false;
      }
      hasHeader = true;
    } else if (chunkType === 'IHDR') {
      return false;
    }

    if (
      !['IHDR', 'PLTE', 'IDAT', 'IEND'].includes(chunkType) &&
      chunkType[0] === chunkType[0].toUpperCase()
    ) {
      return false;
    }
    if (
      pngCrc32(buffer, offset + 4, dataEnd) !== buffer.readUInt32BE(dataEnd)
    ) {
      return false;
    }

    if (chunkType === 'IDAT') {
      hasImageData = true;
    }
    offset = chunkEnd;

    if (chunkType === 'IEND') {
      return chunkLength === 0 && hasImageData && offset === buffer.length;
    }
  }

  return false;
}

function hasCompleteJpegMarkers(buffer: Buffer): boolean {
  if (
    buffer.length < 4 ||
    buffer[0] !== 0xff ||
    buffer[1] !== 0xd8 ||
    buffer[buffer.length - 2] !== 0xff ||
    buffer[buffer.length - 1] !== 0xd9
  ) {
    return false;
  }

  let offset = 2;
  let hasFrame = false;
  while (offset < buffer.length - 2) {
    if (buffer[offset] !== 0xff) {
      return false;
    }
    while (buffer[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buffer.length - 2) {
      return false;
    }

    const marker = buffer[offset];
    offset += 1;
    if (marker === 0xd9) {
      return false;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > buffer.length - 2) {
      return false;
    }

    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length - 2) {
      return false;
    }

    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (segmentLength < 8) {
        return false;
      }
      hasFrame = true;
    }

    if (marker === 0xda) {
      return (
        hasFrame &&
        segmentLength >= 6 &&
        offset + segmentLength < buffer.length - 2
      );
    }
    offset += segmentLength;
  }

  return false;
}

function isValidWebpImageChunk(
  buffer: Buffer,
  chunkType: string,
  dataStart: number,
  chunkLength: number,
): boolean {
  if (chunkType === 'VP8 ') {
    return (
      chunkLength >= 10 &&
      (buffer[dataStart] & 1) === 0 &&
      buffer[dataStart + 3] === 0x9d &&
      buffer[dataStart + 4] === 0x01 &&
      buffer[dataStart + 5] === 0x2a
    );
  }
  return (
    chunkType === 'VP8L' &&
    chunkLength >= 5 &&
    buffer[dataStart] === 0x2f &&
    (buffer[dataStart + 4] & 0xe0) === 0
  );
}

function hasCompleteWebpChunks(buffer: Buffer): boolean {
  if (
    buffer.length < 20 ||
    buffer.toString('ascii', 0, 4) !== 'RIFF' ||
    buffer.readUInt32LE(4) !== buffer.length - 8 ||
    buffer.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return false;
  }

  let offset = 12;
  let hasImageData = false;
  while (offset < buffer.length) {
    if (offset + 8 > buffer.length) {
      return false;
    }

    const chunkType = buffer.toString('ascii', offset, offset + 4);
    const chunkLength = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkLength;
    const chunkEnd = dataEnd + (chunkLength & 1);
    if (chunkEnd > buffer.length) {
      return false;
    }

    if (chunkType === 'VP8X' && chunkLength !== 10) {
      return false;
    }
    if (isValidWebpImageChunk(buffer, chunkType, dataStart, chunkLength)) {
      hasImageData = true;
    }
    if (chunkType === 'ANMF') {
      let frameOffset = dataStart + 16;
      if (chunkLength < 24) {
        return false;
      }
      while (frameOffset < dataEnd) {
        if (frameOffset + 8 > dataEnd) {
          return false;
        }
        const frameType = buffer.toString(
          'ascii',
          frameOffset,
          frameOffset + 4,
        );
        const frameLength = buffer.readUInt32LE(frameOffset + 4);
        const frameDataStart = frameOffset + 8;
        const frameDataEnd = frameDataStart + frameLength;
        const paddedFrameEnd = frameDataEnd + (frameLength & 1);
        if (paddedFrameEnd > dataEnd) {
          return false;
        }
        if (
          isValidWebpImageChunk(buffer, frameType, frameDataStart, frameLength)
        ) {
          hasImageData = true;
        }
        frameOffset = paddedFrameEnd;
      }
      if (frameOffset !== dataEnd) {
        return false;
      }
    }

    offset = chunkEnd;
  }

  return offset === buffer.length && hasImageData;
}

export function detectImageMimeFromImageData(
  buffer: Buffer,
): SupportedImageMime | null {
  const signatureMime = detectImageMimeFromSignature(buffer.subarray(0, 12));
  if (!signatureMime) {
    return null;
  }

  try {
    const dimensions = imageSize(buffer);
    const expectedType =
      signatureMime === 'image/jpeg'
        ? 'jpg'
        : signatureMime === 'image/png'
          ? 'png'
          : 'webp';
    if (
      dimensions.type !== expectedType ||
      dimensions.width <= 0 ||
      dimensions.height <= 0
    ) {
      return null;
    }
  } catch {
    return null;
  }

  if (signatureMime === 'image/jpeg' && !hasCompleteJpegMarkers(buffer)) {
    return null;
  }
  if (signatureMime === 'image/png' && !hasCompletePngChunks(buffer)) {
    return null;
  }
  if (signatureMime === 'image/webp' && !hasCompleteWebpChunks(buffer)) {
    return null;
  }

  return signatureMime;
}

export interface StoredImageStream {
  stream: ReadStream;
  size: number;
}

@Injectable()
export class ComplaintAttachmentStorage {
  private readonly directory: string;
  private readonly logger = new Logger(ComplaintAttachmentStorage.name);

  constructor(configService: ConfigService) {
    this.directory = resolveAttachmentUploadDirectory(
      configService.get<string>('UPLOAD_DIR') ?? './uploads',
    );
  }

  async detectImageMime(storedFileName: string): Promise<string> {
    const imageData = await readFile(this.filePath(storedFileName)).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') {
          throw new NotFoundException('Uploaded image file not found');
        }
        throw error;
      },
    );

    const mimeType = detectImageMimeFromImageData(imageData);
    if (!mimeType) {
      throw new UnsupportedMediaTypeException(
        'The uploaded file is not a valid JPEG, PNG, or WebP image',
      );
    }
    return mimeType;
  }

  async openImage(storedFileName: string): Promise<StoredImageStream> {
    const filePath = this.filePath(storedFileName);
    let fileStats;
    try {
      fileStats = await lstat(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundException('Attachment image not found');
      }
      throw error;
    }

    if (!fileStats.isFile() || fileStats.isSymbolicLink()) {
      throw new NotFoundException('Attachment image not found');
    }

    return {
      stream: createReadStream(filePath),
      size: fileStats.size,
    };
  }

  async remove(storedFileName: string): Promise<void> {
    await rm(this.filePath(storedFileName), { force: true });
  }

  async stageRemoval(storedFileName: string): Promise<string | null> {
    const deletionId = randomUUID();
    try {
      await rename(
        this.filePath(storedFileName),
        this.deletionPath(deletionId),
      );
      return deletionId;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async restoreRemoval(
    storedFileName: string,
    deletionId: string,
  ): Promise<void> {
    const stagedPath = this.deletionPath(deletionId);
    const originalPath = this.filePath(storedFileName);
    try {
      await rename(stagedPath, originalPath);
      return;
    } catch (renameError: unknown) {
      try {
        const originalStats = await lstat(originalPath);
        if (originalStats.isFile() && !originalStats.isSymbolicLink()) {
          await rm(stagedPath, { force: true });
          return;
        }
      } catch (checkError: unknown) {
        if (
          !(checkError instanceof Error) ||
          !('code' in checkError) ||
          checkError.code !== 'ENOENT'
        ) {
          throw new AggregateError(
            [renameError, checkError],
            'Unable to determine whether the attachment image was restored',
          );
        }
      }

      try {
        await copyFile(stagedPath, originalPath, constants.COPYFILE_EXCL);
      } catch (copyError: unknown) {
        throw new AggregateError(
          [renameError, copyError],
          'Unable to restore the staged attachment image',
        );
      }

      try {
        await rm(stagedPath, { force: true });
      } catch (cleanupError: unknown) {
        this.logCleanupFailure(cleanupError);
      }
    }
  }

  async completeRemoval(deletionId: string): Promise<void> {
    await rm(this.deletionPath(deletionId), { force: true });
  }

  logCleanupFailure(error: unknown): void {
    this.logger.error(
      'Unable to clean up a complaint attachment file',
      error instanceof Error ? error.stack : undefined,
    );
  }

  private filePath(storedFileName: string): string {
    if (!STORED_FILE_PATTERN.test(storedFileName)) {
      throw new NotFoundException('Attachment image not found');
    }
    return join(this.directory, storedFileName);
  }

  private deletionPath(deletionId: string): string {
    if (!DELETION_ID_PATTERN.test(deletionId)) {
      throw new NotFoundException('Attachment image not found');
    }
    return join(this.directory, `.deleting-${deletionId}`);
  }
}
