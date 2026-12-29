import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ComplaintAttachmentService } from './complaint-attachment.service.js';
import { ComplaintAttachmentController } from './complaint-attachment.controller.js';
import { ComplaintAttachment } from './entities/complaint-attachment.entity.js';
import {
  ComplaintAttachmentStorage,
  createAttachmentMulterOptions,
} from './complaint-attachment.storage.js';
import { ComplaintsModule } from '../complaints/complaints.module.js';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([ComplaintAttachment]),
    ComplaintsModule,
    MulterModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        createAttachmentMulterOptions(
          configService.get<string>('UPLOAD_DIR') ?? './uploads',
          configService.getOrThrow<number>('MAX_FILE_SIZE'),
        ),
    }),
  ],
  controllers: [ComplaintAttachmentController],
  providers: [ComplaintAttachmentService, ComplaintAttachmentStorage],
  exports: [ComplaintAttachmentService],
})
export class ComplaintAttachmentModule {}
