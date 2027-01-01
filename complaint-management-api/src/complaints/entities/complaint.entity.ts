import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToOne,
  ManyToMany,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Priority } from '../../common/enums/priority.enum.js';
import { ComplaintStatus } from '../../common/enums/complaint-status.enum.js';
import type { User } from '../../users/entities/user.entity.js';
import type { Category } from '../../categories/entities/category.entity.js';
import type { Tag } from '../../tag/entities/tag.entity.js';
import type { ComplaintAssignment } from '../../complaint-assignments/entities/complaint-assignment.entity.js';
import type { ComplaintHistory } from '../../complaint-history/entities/complaint-history.entity.js';
import type { ComplaintAttachment } from '../../complaint-attachment/entities/complaint-attachment.entity.js';
import type { Notification } from '../../notifications/entities/notification.entity.js';
import type { Feedback } from '../../feedback/entities/feedback.entity.js';

@Entity('complaints')
@Index('IDX_complaints_reporter_status', ['reporterId', 'status'])
@Index('IDX_complaints_status_priority', ['status', 'priority'])
@Index('IDX_complaints_category', ['categoryId'])
export class Complaint {
  @PrimaryGeneratedColumn()
  complaintId: number;
  @Column({ name: 'reporter_id' })
  reporterId: number;
  @Column({ length: 30, unique: true })
  trackingCode: string;
  @Column({ name: 'category_id' })
  categoryId: number;
  @Column({ length: 150 })
  title: string;
  @Column({ type: 'text' })
  description: string;
  @Column({ length: 255 })
  location: string;
  @Column({ type: 'enum', enum: Priority })
  priority: Priority;
  @Column({
    type: 'enum',
    enum: ComplaintStatus,
    default: ComplaintStatus.SUBMITTED,
  })
  status: ComplaintStatus;
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;
  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;
  @ManyToOne('User', (user: User) => user.complaints, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'reporter_id' })
  reporter: User;
  @ManyToOne('Category', (category: Category) => category.complaints, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'category_id' })
  category: Category;
  @ManyToMany('Tag', (tag: Tag) => tag.complaints)
  @JoinTable({
    name: 'complaint_tags',
    joinColumn: { name: 'complaintId', referencedColumnName: 'complaintId' },
    inverseJoinColumn: { name: 'tagId', referencedColumnName: 'tagId' },
  })
  tags: Tag[];
  @OneToMany('ComplaintAssignment', (a: ComplaintAssignment) => a.complaint)
  assignments: ComplaintAssignment[];
  @OneToMany('ComplaintHistory', (h: ComplaintHistory) => h.complaint)
  history: ComplaintHistory[];
  @OneToMany('ComplaintAttachment', (a: ComplaintAttachment) => a.complaint)
  attachments: ComplaintAttachment[];
  @OneToMany('Notification', (n: Notification) => n.complaint)
  notifications: Notification[];
  @OneToOne('Feedback', (f: Feedback) => f.complaint)
  feedback: Feedback;
}
