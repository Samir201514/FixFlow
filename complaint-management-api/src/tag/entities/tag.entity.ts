import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Complaint } from '../../complaints/entities/complaint.entity.js';

@Entity('tags')
export class Tag {
  @PrimaryGeneratedColumn()
  tagId: number;

  @Column({ type: 'citext', unique: true })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @ManyToMany('Complaint', (complaint: Complaint) => complaint.tags)
  complaints: Complaint[];
}
