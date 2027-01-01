import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Complaint } from '../../complaints/entities/complaint.entity.js';
import { User } from '../../users/entities/user.entity.js';

@Entity('complaint_attachments')
@Index(['complaintId'])
@Index('IDX_complaint_attachments_complaint_uploaded', [
  'complaintId',
  'uploadedAt',
])
@Index(['uploaderId'])
export class ComplaintAttachment {
  @PrimaryGeneratedColumn()
  attachmentId: number;

  @Column({ name: 'complaintId' })
  complaintId: number;

  @Column({ name: 'uploader_id' })
  uploaderId: number;

  @Column({ length: 255 })
  fileName: string;

  @Column({ type: 'text' })
  fileUrl: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  fileType: string | null;

  @Column({
    name: 'stored_file_name',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  storedFileName: string | null;

  @Column({ type: 'integer', nullable: true })
  fileSize: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  uploadedAt: Date;

  @ManyToOne(() => Complaint, (complaint) => complaint.attachments, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'complaintId' })
  complaint: Complaint;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'uploader_id' })
  uploader: User;
}
