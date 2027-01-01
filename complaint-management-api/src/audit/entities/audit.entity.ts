import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { AuditCategory } from '../../common/enums/audit-category.enum.js';

@Entity('audit_logs')
@Index('IDX_audit_category_created', ['category', 'createdAt'])
@Index('IDX_audit_actor_created', ['actorId', 'createdAt'])
@Index('IDX_audit_target', ['targetType', 'targetId'])
export class AuditLog {
  @PrimaryGeneratedColumn()
  auditId: number;

  @Column({ type: 'enum', enum: AuditCategory })
  category: AuditCategory;

  @Column({ type: 'varchar', length: 100 })
  action: string;

  @Column({ type: 'integer', nullable: true })
  actorId: number | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  actorRole: string | null;

  @Column({ type: 'varchar', length: 60, nullable: true })
  targetType: string | null;

  @Column({ type: 'integer', nullable: true })
  targetId: number | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
