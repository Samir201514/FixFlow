import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  ParseIntPipe,
  UploadedFile,
  UseInterceptors,
  Res,
  Header,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { pipeline } from 'node:stream/promises';
import { ComplaintAttachmentService } from './complaint-attachment.service.js';
import { CreateComplaintAttachmentDto } from './dto/create-complaint-attachment.dto.js';
import { UpdateComplaintAttachmentDto } from './dto/update-complaint-attachment.dto.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import type { IAuthUser } from '../common/interfaces/auth-user.interface.js';

@ApiTags('Complaint Attachments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('complaint-attachment')
export class ComplaintAttachmentController {
  constructor(
    private readonly complaintAttachmentService: ComplaintAttachmentService,
  ) {}

  @Post()
  create(
    @Body() dto: CreateComplaintAttachmentDto,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.complaintAttachmentService.create(user, dto);
  }

  @Post('complaint/:complaintId/upload')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  uploadImage(
    @Param('complaintId', ParseIntPipe) complaintId: number,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.complaintAttachmentService.uploadImage(complaintId, user, file);
  }

  @Get('complaint/:complaintId')
  findByComplaint(
    @Param('complaintId', ParseIntPipe) complaintId: number,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.complaintAttachmentService.findByComplaint(complaintId, user);
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.complaintAttachmentService.findOne(id, user);
  }

  @Get(':id/image')
  @Header('X-Content-Type-Options', 'nosniff')
  async getImage(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: IAuthUser,
    @Res() response: Response,
  ): Promise<void> {
    const image = await this.complaintAttachmentService.getImage(id, user);
    response.setHeader('Content-Type', image.fileType);
    response.setHeader('Content-Length', image.size);
    response.setHeader('Content-Disposition', 'inline');
    await pipeline(image.stream, response);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateComplaintAttachmentDto,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.complaintAttachmentService.update(id, user, dto);
  }

  @Delete(':id')
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: IAuthUser,
  ) {
    return this.complaintAttachmentService.remove(id, user);
  }
}
