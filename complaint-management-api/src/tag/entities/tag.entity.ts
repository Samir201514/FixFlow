import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Complaint } from '../../complaints/entities/complaint.entity.js';

@Entity('tags')
@Index('UQ_tags_name_ci', { synchronize: false })
export class Tag {
  @PrimaryGeneratedColumn()
  tagId: number;

  @Column({ length: 50, unique: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToMany('Complaint', (complaint: Complaint) => complaint.tags)
  complaints: Complaint[];
}
