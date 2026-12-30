import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsInt,
  Min,
  MaxLength,
  ValidatorConstraint,
  type ValidatorConstraintInterface,
  Validate,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';

function containsControlCharacter(value: string): boolean {
  return Array.from(value).some((character) => {
    const codePoint = character.codePointAt(0);
    return (
      codePoint !== undefined &&
      (codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f))
    );
  });
}

@ValidatorConstraint({ name: 'safeAttachmentUrl', async: false })
export class SafeAttachmentUrlConstraint
  implements ValidatorConstraintInterface
{
  validate(value: unknown): boolean {
    if (
      typeof value !== 'string' ||
      value.length === 0 ||
      value !== value.trim() ||
      containsControlCharacter(value) ||
      value.includes('\\') ||
      value.startsWith('//')
    ) {
      return false;
    }

    if (!/^[a-z][a-z\d+.-]*:/i.test(value)) {
      return true;
    }

    if (!/^https?:\/\//i.test(value)) {
      return false;
    }

    try {
      const url = new URL(value);
      return (
        (url.protocol === 'http:' || url.protocol === 'https:') &&
        url.hostname.length > 0 &&
        url.username.length === 0 &&
        url.password.length === 0
      );
    } catch {
      return false;
    }
  }

  defaultMessage(): string {
    return 'fileUrl must be an HTTP(S) URL or a relative path';
  }
}

export class CreateComplaintAttachmentDto {
  @ApiProperty({ example: 101 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  complaintId: number;
  @ApiProperty({
    example: 'projector-error.png',
    description: 'The name of the uploaded file',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName: string;
  @ApiProperty({
    example: 'https://example.com/files/projector-error.png',
    description: 'The URL or path where the file is stored',
  })
  @IsString()
  @IsNotEmpty()
  @Validate(SafeAttachmentUrlConstraint)
  fileUrl: string;
  @ApiPropertyOptional({
    example: 'image/png',
    description: 'MIME type of the file',
  })
  @IsString()
  @IsOptional()
  @MaxLength(50)
  fileType?: string;
}
