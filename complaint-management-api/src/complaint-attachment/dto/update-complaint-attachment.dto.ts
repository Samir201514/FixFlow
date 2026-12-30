import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Validate,
  ValidateIf,
} from 'class-validator';
import { SafeAttachmentUrlConstraint } from './create-complaint-attachment.dto.js';

export class UpdateComplaintAttachmentDto {
  @ApiPropertyOptional({ example: 'projector-error-updated.png' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName?: string;

  @ApiPropertyOptional({
    example: 'https://example.com/files/projector-error.png',
    description: 'An HTTP(S) URL or relative path; the server does not fetch it',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @Validate(SafeAttachmentUrlConstraint)
  fileUrl?: string;

  @ApiPropertyOptional({ example: 'image/png' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  fileType?: string | null;
}
