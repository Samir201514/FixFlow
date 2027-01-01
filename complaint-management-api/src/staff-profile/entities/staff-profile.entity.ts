import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Relation } from 'typeorm';
import { User } from '../../users/entities/user.entity.js';
import { ComplaintAssignment } from '../../complaint-assignments/entities/complaint-assignment.entity.js';
import { Department } from '../../department/entities/department.entity.js';

@Entity('staff_profiles')
@Index('IDX_staff_profiles_department_id', ['departmentId'])
export class StaffProfile {
  @PrimaryGeneratedColumn()
  staffProfileId: number;

  @Column({ name: 'user_id' })
  userId: number;

  @Column({ name: 'department_id' })
  departmentId: number;

  @Column({ length: 30, unique: true })
  employeeCode: string;

  @Column({ length: 100 })
  designation: string;

  @Column({ default: true })
  isAvailable: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @OneToOne(() => User, (u) => u.staffProfile, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: Relation<User>;

  @ManyToOne(() => Department, (d) => d.staffProfiles, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id' })
  department: Relation<Department>;

  @OneToMany(() => ComplaintAssignment, (a) => a.staffProfile)
  assignments: Relation<ComplaintAssignment[]>;
}
