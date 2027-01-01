import {
  ForbiddenException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Readable } from 'node:stream';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppController } from '../src/app.controller.js';
import { AppService } from '../src/app.service.js';
import { AuditController } from '../src/audit/audit.controller.js';
import { AuditService } from '../src/audit/audit.service.js';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { UserRoles } from '../src/common/enums/user-roles.enum.js';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter.js';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../src/common/guards/roles.guard.js';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor.js';
import { ComplaintAssignmentController } from '../src/complaint-assignments/complaint-assignments.controller.js';
import { ComplaintAssignmentService } from '../src/complaint-assignments/complaint-assignments.service.js';
import { ComplaintAttachmentController } from '../src/complaint-attachment/complaint-attachment.controller.js';
import { ComplaintAttachmentService } from '../src/complaint-attachment/complaint-attachment.service.js';
import { ComplaintsController } from '../src/complaints/complaints.controller.js';
import { ComplaintsService } from '../src/complaints/complaints.service.js';
import { TagsController } from '../src/tag/tag.controller.js';
import { TagsService } from '../src/tag/tag.service.js';
import { UsersController } from '../src/users/users.controller.js';
import { UsersService } from '../src/users/users.service.js';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable } from '@nestjs/common';

const TEST_JWT_SECRET = 'test-super-secret-jwt-key-32-chars!!';

@Injectable()
class TestJwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: TEST_JWT_SECRET,
    });
  }

  validate(payload: { sub: number; email: string; role: UserRoles }) {
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
    };
  }
}

describe('Security, Authorization & Core Workflows (Supertest)', () => {
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let adminToken: string;
  let staffToken: string;
  let userToken: string;

  const mockAuthService = {
    register: vi.fn().mockResolvedValue({
      message: 'User created successfully',
      data: { userId: 10, email: 'new@example.com', role: UserRoles.USER },
    }),
    login: vi.fn().mockResolvedValue({
      message: 'Login Successful',
      data: { accessToken: 'acc', refreshToken: 'ref', expiresIn: 900 },
    }),
    profile: vi.fn().mockResolvedValue({
      message: 'Profile retrieved',
      data: { userId: 3, role: UserRoles.USER },
    }),
    refresh: vi.fn().mockResolvedValue({
      message: 'Token refreshed successfully',
      data: { accessToken: 'acc2', refreshToken: 'ref2', expiresIn: 900 },
    }),
    logout: vi.fn().mockResolvedValue({ message: 'Logout successful' }),
    logoutAll: vi
      .fn()
      .mockResolvedValue({ message: 'Logged out from all devices successfully' }),
    getActiveSessions: vi
      .fn()
      .mockResolvedValue({ message: 'Active sessions retrieved', data: [] }),
    revokeSession: vi
      .fn()
      .mockResolvedValue({ message: 'Session revoked successfully' }),
    changePassword: vi
      .fn()
      .mockResolvedValue({ message: 'Your Password Has Changed Successfully.' }),
    forgotPassword: vi.fn().mockResolvedValue({ message: 'Sent' }),
    requestAccountReactivation: vi
      .fn()
      .mockResolvedValue({ message: 'Reactivation instructions sent' }),
    reactivateAccountWithOtp: vi.fn().mockResolvedValue({
      message: 'Account reactivated. Please log in again.',
      data: { userId: 3, isActive: true },
    }),
    verifyResetOtp: vi
      .fn()
      .mockResolvedValue({ message: 'Verified', data: { resetToken: 'tok' } }),
    resetPassword: vi
      .fn()
      .mockResolvedValue({ message: 'Password reset successful' }),
  };

  const mockUsersService = {
    createUser: vi.fn().mockResolvedValue({ message: 'Created', data: {} }),
    findAll: vi.fn().mockResolvedValue({ message: 'OK', data: [], meta: null }),
    updateUser: vi.fn().mockResolvedValue({ message: 'Updated', data: {} }),
    removeUser: vi.fn().mockResolvedValue({ message: 'Deleted', data: null }),
    updateUserStatus: vi
      .fn()
      .mockResolvedValue({ message: 'Status updated', data: {} }),
  };

  const mockTagsService = {
    create: vi.fn().mockResolvedValue({ message: 'Tag created', data: { tagId: 1 } }),
    findAll: vi.fn().mockResolvedValue({ message: 'Tags retrieved', data: [] }),
    findOne: vi.fn().mockResolvedValue({ message: 'Tag retrieved', data: { tagId: 1 } }),
    update: vi.fn().mockResolvedValue({ message: 'Tag updated', data: { tagId: 1 } }),
    remove: vi.fn().mockResolvedValue({ message: 'Tag deleted', data: null }),
  };

  const mockComplaintsService = {
    create: vi.fn().mockResolvedValue({
      message: 'Complaint created successfully',
      data: { complaintId: 1, trackingCode: 'CMP-2026-0001' },
    }),
    findAll: vi.fn().mockResolvedValue({ message: 'OK', data: [] }),
    findMine: vi.fn().mockResolvedValue({ message: 'OK', data: [] }),
    findByTrackingCode: vi.fn().mockResolvedValue({ message: 'OK', data: {} }),
    findOne: vi.fn().mockResolvedValue({ message: 'OK', data: {} }),
    getHistory: vi.fn().mockResolvedValue({ message: 'OK', data: [] }),
    update: vi.fn().mockResolvedValue({ message: 'Updated', data: {} }),
    remove: vi.fn().mockResolvedValue({ message: 'Deleted', data: null }),
    review: vi.fn().mockResolvedValue({ message: 'Reviewed', data: {} }),
    confirm: vi.fn().mockResolvedValue({ message: 'Closed', data: {} }),
    reopen: vi.fn().mockResolvedValue({ message: 'Reopened', data: {} }),
  };

  const mockAssignmentService = {
    assign: vi.fn().mockResolvedValue({ message: 'Assigned', data: {} }),
    findAll: vi.fn().mockResolvedValue({ message: 'OK', data: [] }),
    findMine: vi.fn().mockResolvedValue({ message: 'OK', data: [] }),
    findOne: vi.fn().mockResolvedValue({ message: 'OK', data: {} }),
    reassign: vi.fn().mockResolvedValue({ message: 'Reassigned', data: {} }),
    accept: vi.fn().mockResolvedValue({ message: 'Accepted', data: {} }),
    reject: vi.fn().mockResolvedValue({ message: 'Rejected', data: {} }),
    progress: vi.fn().mockResolvedValue({ message: 'Progress', data: null }),
    resolve: vi.fn().mockResolvedValue({ message: 'Resolved', data: {} }),
  };

  const mockAttachmentService = {
    create: vi.fn().mockResolvedValue({ attachmentId: 1 }),
    uploadImage: vi.fn().mockResolvedValue({ attachmentId: 1 }),
    findByComplaint: vi.fn().mockResolvedValue([]),
    findOne: vi.fn().mockResolvedValue({ attachmentId: 1 }),
    getImage: vi.fn().mockImplementation(async (_id, user) => {
      if (user.userId === 99) {
        throw new ForbiddenException('You do not have access to this complaint');
      }
      const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
      return {
        stream: Readable.from(pngBytes),
        size: pngBytes.length,
        fileType: 'image/png',
      };
    }),
    update: vi.fn().mockResolvedValue({ attachmentId: 1 }),
    remove: vi.fn().mockImplementation(async (_id, user) => {
      if (user.userId === 99) {
        throw new ForbiddenException(
          'You do not have permission to manage this attachment',
        );
      }
    }),
  };

  const mockAuditService = {
    findAll: vi.fn().mockResolvedValue({
      message: 'Audit events retrieved successfully',
      data: [{ auditId: 1, category: 'AUTH', action: 'USER_LOGIN' }],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    }),
    findOne: vi.fn().mockResolvedValue({
      message: 'Audit event retrieved successfully',
      data: { auditId: 1, category: 'AUTH', action: 'USER_LOGIN' },
    }),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        PassportModule,
        JwtModule.register({ secret: TEST_JWT_SECRET }),
      ],
      controllers: [
        AppController,
        AuthController,
        UsersController,
        TagsController,
        ComplaintsController,
        ComplaintAssignmentController,
        ComplaintAttachmentController,
        AuditController,
      ],
      providers: [
        AppService,
        Reflector,
        TestJwtStrategy,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: AuthService, useValue: mockAuthService },
        { provide: UsersService, useValue: mockUsersService },
        { provide: TagsService, useValue: mockTagsService },
        { provide: ComplaintsService, useValue: mockComplaintsService },
        { provide: ComplaintAssignmentService, useValue: mockAssignmentService },
        { provide: ComplaintAttachmentService, useValue: mockAttachmentService },
        { provide: AuditService, useValue: mockAuditService },
      ],
    })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();

    jwtService = moduleFixture.get(JwtService);
    adminToken = jwtService.sign({
      sub: 1,
      email: 'admin@fixflow.test',
      role: UserRoles.ADMIN,
    });
    staffToken = jwtService.sign({
      sub: 2,
      email: 'staff@fixflow.test',
      role: UserRoles.STAFF,
    });
    userToken = jwtService.sign({
      sub: 3,
      email: 'user@fixflow.test',
      role: UserRoles.USER,
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Public vs Protected Endpoints', () => {
    it('allows public health endpoint without JWT', async () => {
      const res = await request(app.getHttpServer()).get('/').expect(200);
      expect(res.body).toMatchObject({
        success: true,
        data: 'Hello World!',
      });
    });

    it('allows public auth login without JWT', async () => {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'user@fixflow.test', password: 'Password1!' })
        .expect(200);
    });

    it('exposes account reactivation OTP routes publicly and validates their DTOs', async () => {
      mockAuthService.requestAccountReactivation.mockClear();
      mockAuthService.reactivateAccountWithOtp.mockClear();

      await request(app.getHttpServer())
        .post('/auth/reactivation/request')
        .send({ email: 'user@fixflow.test' })
        .expect(200);

      expect(mockAuthService.requestAccountReactivation).toHaveBeenCalledWith({
        email: 'user@fixflow.test',
      });

      await request(app.getHttpServer())
        .post('/auth/reactivation/verify')
        .send({ email: 'user@fixflow.test', otp: '12345' })
        .expect(200);

      expect(mockAuthService.reactivateAccountWithOtp).toHaveBeenCalledWith({
        email: 'user@fixflow.test',
        otp: '12345',
      });

      await request(app.getHttpServer())
        .post('/auth/reactivation/verify')
        .send({ email: 'user@fixflow.test', otp: '12', userId: 3 })
        .expect(400);

      expect(mockAuthService.reactivateAccountWithOtp).toHaveBeenCalledTimes(1);
    });

    it('rejects protected endpoints without JWT with 401', async () => {
      await request(app.getHttpServer()).get('/auth/profile').expect(401);
      await request(app.getHttpServer()).get('/complaints').expect(401);
      await request(app.getHttpServer()).get('/audit').expect(401);
      await request(app.getHttpServer())
        .get('/complaint-attachment/1/image')
        .expect(401);
    });
  });

  describe('Role-Based Access Control', () => {
    it.each([
      {
        role: UserRoles.USER,
        userId: 3,
        token: () => userToken,
        bodyRole: UserRoles.ADMIN,
      },
      {
        role: UserRoles.STAFF,
        userId: 2,
        token: () => staffToken,
        bodyRole: UserRoles.USER,
      },
    ])(
      'allows $role to update their own status using authenticated identity',
      async ({ role, userId, token, bodyRole }) => {
        mockUsersService.updateUserStatus.mockClear();

        await request(app.getHttpServer())
          .patch(`/users/${userId}/status`)
          .set('Authorization', `Bearer ${token()}`)
          .send({ isActive: false, role: bodyRole })
          .expect(200);

        expect(mockUsersService.updateUserStatus).toHaveBeenCalledWith(
          userId,
          { isActive: false, role: bodyRole },
          expect.objectContaining({ userId, role }),
        );
      },
    );

    it('rejects a client-supplied actor ID in the status request body', async () => {
      mockUsersService.updateUserStatus.mockClear();

      await request(app.getHttpServer())
        .patch('/users/3/status')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ isActive: false, userId: 1 })
        .expect(400);

      expect(mockUsersService.updateUserStatus).not.toHaveBeenCalled();
    });

    it('restricts /audit endpoints to ADMIN only', async () => {
      await request(app.getHttpServer())
        .get('/audit')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .get('/audit/1')
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(403);

      const res = await request(app.getHttpServer())
        .get('/audit')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
    });

    it('restricts tag mutations to ADMIN while allowing authenticated reads', async () => {
      await request(app.getHttpServer())
        .get('/tags')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      await request(app.getHttpServer())
        .post('/tags')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Urgent' })
        .expect(403);

      await request(app.getHttpServer())
        .patch('/tags/1')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ name: 'Electrical' })
        .expect(403);

      await request(app.getHttpServer())
        .delete('/tags/1')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .post('/tags')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Urgent' })
        .expect(201);
    });

    it('allows self-deletion routes for USER/STAFF and ADMIN deletion of another account', async () => {
      mockUsersService.removeUser.mockClear();

      await request(app.getHttpServer())
        .delete('/users/3')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);
      expect(mockUsersService.removeUser).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ userId: 3, role: UserRoles.USER }),
      );

      await request(app.getHttpServer())
        .delete('/users/2')
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200);
      expect(mockUsersService.removeUser).toHaveBeenCalledWith(
        2,
        expect.objectContaining({ userId: 2, role: UserRoles.STAFF }),
      );

      await request(app.getHttpServer())
        .delete('/users/5')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);
      expect(mockUsersService.removeUser).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ userId: 1, role: UserRoles.ADMIN }),
      );
    });

    it('enforces role boundaries on complaint and assignment endpoints', async () => {
      await request(app.getHttpServer())
        .post('/complaints')
        .set('Authorization', `Bearer ${staffToken}`)
        .send({
          categoryId: 1,
          title: 'Broken AC',
          description: 'AC is not cooling in room 101',
          location: 'Building A',
        })
        .expect(403);

      await request(app.getHttpServer())
        .post('/complaints')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          categoryId: 1,
          title: 'Broken AC',
          description: 'AC is not cooling in room 101',
          location: 'Building A',
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch('/assignments/1/accept')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .patch('/assignments/1/accept')
        .set('Authorization', `Bearer ${staffToken}`)
        .expect(200);
    });
  });

  describe('Attachment Security & Validation', () => {
    it('serves attachment image with nosniff header for authorized users and returns 403 for unauthorized', async () => {
      const res = await request(app.getHttpServer())
        .get('/complaint-attachment/1/image')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-type']).toContain('image/png');
      expect(res.headers['content-disposition']).toBe('inline');

      const otherUserToken = jwtService.sign({
        sub: 99,
        email: 'other@fixflow.test',
        role: UserRoles.USER,
      });

      await request(app.getHttpServer())
        .get('/complaint-attachment/1/image')
        .set('Authorization', `Bearer ${otherUserToken}`)
        .expect(403);

      await request(app.getHttpServer())
        .delete('/complaint-attachment/1')
        .set('Authorization', `Bearer ${otherUserToken}`)
        .expect(403);
    });

    it('formats ValidationPipe errors consistently via HttpExceptionFilter', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'not-an-email', unknownField: 'bad' })
        .expect(400);

      expect(res.body).toMatchObject({
        success: false,
        statusCode: 400,
        error: 'Bad Request',
      });
      expect(Array.isArray(res.body.message)).toBe(true);
    });
  });
});
