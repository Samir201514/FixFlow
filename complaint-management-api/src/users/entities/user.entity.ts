import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { Exclude } from 'class-transformer';
import { StaffProfile } from '../../staff-profile/entities/staff-profile.entity.js';
import { Complaint } from '../../complaints/entities/complaint.entity.js';
import { Notification } from '../../notifications/entities/notification.entity.js';
import { UserRoles } from '../../common/enums/user-roles.enum.js';
import { RefreshToken } from '../../auth/entities/refresh-token.entity.js';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  userId: number;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 100, unique: true })
  email: string;

  @Column({ length: 200, select: false })
  @Exclude()
  password: string;

  @Column({
    type: 'varchar',
    length: 20,
    nullable: true,
  })
  phone: string | null;

  @Column({ type: 'enum', enum: UserRoles, default: UserRoles.USER })
  role: UserRoles;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 0 })
  failedLoginAttempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  failedLoginWindowStartedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  lockedUntil: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamptz' })
  deletedAt: Date | null;

  @OneToOne(() => StaffProfile, (staffProfile) => staffProfile.user)
  staffProfile: Relation<StaffProfile>;

  @OneToMany(() => Complaint, (complaint: Complaint) => complaint.reporter)
  complaints: Relation<Complaint[]>;

  @OneToMany(
    () => Notification,
    (notification: Notification) => notification.user,
  )
  notifications: Relation<Notification[]>;

  @OneToMany(
    () => RefreshToken,
    (refreshToken: RefreshToken) => refreshToken.user,
  )
  refreshTokens: Relation<RefreshToken[]>;
}
