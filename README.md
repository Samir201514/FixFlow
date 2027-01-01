# FixFlow – Smart Complaint & Issue Resolution Management System

FixFlow is a centralized complaint management REST API designed to streamline how organizations receive, manage, assign, track, and resolve complaints.

The system provides a structured complaint resolution workflow in which users can submit complaints and track their progress, administrators can review complaints and assign them to appropriate staff members, and staff can manage assigned complaints through to resolution.

FixFlow is built using **NestJS, TypeScript, PostgreSQL, and TypeORM**, with JWT-based authentication and role-based authorization.

## Project Demonstration

[Watch the FixFlow Project Demonstration Video](https://drive.google.com/file/d/1uRofqkcu6D8J_WKbkBIUO98677IAeZ2_/view?usp=sharing)

## Features

### Authentication & Authorization

- User registration and login.
- Password hashing.
- JWT-based authentication.
- Role-based access control (`USER`, `STAFF`, `ADMIN`).
- Protected API endpoints.
- Password changes and emailed OTP password recovery.

### User Management

- Create, retrieve, update, and manage user accounts.
- Role-based access restrictions.

### Department & Staff Management

- Department management.
- Staff profile management.
- Staff assignment and reassignment.

### Complaint Management

- Submit and manage complaints.
- Categorize and prioritize complaints.
- Generate unique complaint tracking codes.
- Track complaint status and progress.
- Review and manage complaint requests.

### Assignment & Resolution

- Assign complaints to staff members.
- Accept or reject assignments.
- Update complaint progress.
- Resolve complaints.
- Allow users to confirm resolution or request reopening.

### Additional Features

- Complaint categories and tags.
- Complaint status history.
- Notifications.
- Complaint feedback.
- DTO validation and structured error handling.
- Request logging and request ID tracking.
- HTTP response security headers.

## Technology Stack

| Technology        | Purpose                   |
| ----------------- | ------------------------- |
| NestJS            | Backend framework         |
| TypeScript        | Programming language      |
| PostgreSQL        | Relational database       |
| TypeORM           | Object-relational mapping |
| JWT               | Authentication            |
| bcrypt            | Password hashing          |
| class-validator   | Request validation        |
| class-transformer | Data transformation       |
| Swagger           | API documentation         |
| Postman           | API testing               |
| Helmet            | HTTP security headers     |

## Project Structure

```text
FixFlow/
│
├── complaint-management-api/
│   ├── src/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── departments/
│   │   ├── staff-profiles/
│   │   ├── categories/
│   │   ├── complaints/
│   │   ├── assignments/
│   │   ├── complaint-history/
│   │   ├── complaint-attachments/
│   │   ├── notifications/
│   │   ├── feedback/
│   │   ├── tags/
│   │   ├── database/
│   │   ├── common/
│   │   ├── config/
│   │   ├── app.module.ts
│   │   └── main.ts
│   │
│   ├── test/
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   └── tsconfig.json
│
└── README.md
```

_The structure above provides an overview of the main application directories and configuration files._

## Prerequisites

Make sure the following software is installed:

- [Node.js](https://nodejs.org/) – JavaScript runtime.
- [npm](https://www.npmjs.com/) – Package manager (included with Node.js).
- [PostgreSQL](https://www.postgresql.org/download/) – Relational database.
- [Git](https://git-scm.com/) – Version control.

Verify the installations:

```bash
node --version
npm --version
git --version
```

## Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Samir201514/FixFlow.git
```

### 2. Navigate to the Backend Directory

```bash
cd FixFlow/complaint-management-api
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure PostgreSQL

Make sure your PostgreSQL server is running.

Create a database for the project:

```sql
CREATE DATABASE fixflow_db;
```

You can execute this command through pgAdmin or the PostgreSQL command-line interface.

### 5. Configure Environment Variables

From the `complaint-management-api` directory, copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

The application loads `.env`; `.env.example` is a template and is not loaded directly. Replace the database and JWT placeholders in `.env`. The template includes the attachment storage settings shown below.

Ensure the variable names match the application's environment validation schema.

```env
# Application
PORT=3000
NODE_ENV=development

# PostgreSQL Database
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_database_password
DB_DATABASE=fixflow_db

# JWT Authentication
JWT_SECRET_KEY=replace_with_a_secure_random_secret
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_TTL_DAYS=7
BCRYPT_ROUNDS=10

# Password reset email
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-google-app-password
SMTP_FROM=your-email@gmail.com
OTP_HASH_SECRET=replace-with-a-random-secret-of-at-least-32-characters

# Local complaint image storage (5 MiB maximum)
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=5242880
```

**Important:**

- Replace the database credentials with your own PostgreSQL credentials.
- Use a strong, unique JWT secret.
- Never commit your `.env` file or expose database credentials.
- Configure SMTP credentials and `OTP_HASH_SECRET` before using password recovery.
- Keep `.env.example` limited to placeholder values.
- `UPLOAD_DIR` is created automatically and is ignored by Git. Uploaded complaint images are stored there and served only through authenticated API routes.
- `MAX_FILE_SIZE` may be lowered for an environment but cannot exceed 5 MiB.

### Database migrations

The current application enables TypeORM schema synchronization. This setting is appropriate only for local/development use and is not a production-safe migration strategy. Migration registration and automatic migration execution are disabled in application startup.

For an existing database created with the legacy complaint-tag schema, a standalone reviewed migration remains available for manual use:

```powershell
npm run migration:show
npm run migration:run
```

The migration is not run automatically. It retains `complaint_tags_legacy_backup` for verification. Keep that recovery table for as long as rollback may be required; removing it makes `npm run migration:revert` unavailable. `npm run migration:revert` is a manual, reviewed rollback that restores the legacy table shape and current associations.

The repository does not yet include a baseline migration for an empty database. A new empty database therefore needs its base schema provisioned separately before the complaint-tag upgrade migration can run.

### Testing complaint image uploads with Postman

Use the existing [Complaint Attachment requests](./postman/collections/FixFlow%20Complaint%20Management%20API/Complaint%20Attachment/) in the FixFlow Postman collection. Configure its `baseUrl`, `accessToken`, `complaintId`, and `imagePath` variables. For **Upload image**, set the `file` form-data field to type **File** and select a local `.jpg`, `.jpeg`, `.png`, or `.webp` image (maximum 5 MiB). Do not set the multipart `Content-Type` header manually. Then run **List attachments**, **Get attachment**, **Get attachment image**, and **Delete attachment**. **Upload without file** demonstrates the expected 400 response.

Local disk storage is intended for development or a single server with persistent storage. Back up the `UPLOAD_DIR` directory and use a shared persistent mount if multiple API instances must access the same image files.

The Postman collection includes **Auth > Change password**, **Auth > Forgot password**, **Auth > Verify reset OTP**, and **Auth > Reset password**. Change-password expects `currentPassword` and `newPassword`; a successful response revokes all refresh-token sessions. For recovery, set `resetEmail`, run Forgot password, enter the emailed five-digit code in `resetOtp`, and run Verify reset OTP. That request stores the returned five-minute `resetToken`; then run Reset password with matching strong passwords. A successful reset also revokes all refresh-token sessions.

### 6. Run the Application

Start the development server:

```bash
npm run start:dev
```

The API should be available at:

```text
http://localhost:3000
```

The port may differ depending on your environment configuration.

## API Documentation

FixFlow uses Swagger to provide interactive API documentation.

Once the application is running, open:

```text
http://localhost:3000/api/docs
```

From Swagger UI, you can:

- Explore available API endpoints.
- View request and response schemas.
- Test API operations.
- Provide a JWT bearer token for protected endpoints.

For protected endpoints, authenticate using the JWT returned by the login endpoint.

## Authentication & User Roles

FixFlow supports three primary user roles:

| Role  | Responsibilities                                                               |
| ----- | ------------------------------------------------------------------------------ |
| USER  | Submit complaints, track progress, provide feedback, and request reopening.    |
| STAFF | Handle assigned complaints and update their progress and resolution status.    |
| ADMIN | Manage users, departments, and categories; review complaints and assign staff. |

### Authentication Endpoints

| Method | Endpoint         | Description                               |
| ------ | ---------------- | ----------------------------------------- |
| POST   | `/auth/register` | Register a new user                       |
| POST   | `/auth/login`    | Authenticate and receive a JWT            |
| GET    | `/auth/profile`  | Retrieve the authenticated user's profile |

## Available API Modules

The application is organized into the following functional modules:

| Module                | Description                                   |
| --------------------- | --------------------------------------------- |
| Auth                  | Registration, login, and authentication       |
| Users                 | User management                               |
| Departments           | Department management                         |
| Staff Profiles        | Staff profile management                      |
| Categories            | Complaint category management                 |
| Complaints            | Complaint creation, retrieval, management, and catalog-tag association |
| Assignments           | Complaint assignment and staff workflow       |
| Complaint History     | Complaint status history                      |
| Complaint Attachments | JWT-protected metadata CRUD and local JPEG, PNG, and WebP uploads |
| Tags                  | Tag catalogue CRUD                            |
| Notifications         | User notifications                            |
| Feedback              | Complaint feedback                            |

Refer to Swagger UI for the complete endpoint list, request formats, and authorization requirements.

## Available npm Scripts

The following are standard NestJS project commands. Check `package.json` for the scripts available in this repository.

```bash
# Start in development mode
npm run start:dev

# Start normally
npm run start

# Build the application
npm run build

# Start the production build
npm run start:prod

# Run unit tests
npm run test

# Run end-to-end tests
npm run test:e2e
```

## Documentation and AI coding agents

Documentation must stay aligned with the implementation. For every code change, debugging task, refactor, or code review, update the Markdown files affected by the work in the same task; do not wait for a separate request and do not edit unrelated docs.

- **When using AI agents:** agents must read [`AGENTS.md`](./AGENTS.md) and [`docs/DOCUMENTATION_MAINTENANCE.md`](./docs/DOCUMENTATION_MAINTENANCE.md), inspect the working tree before changing files, and synchronize affected docs before finishing. If they encounter relevant manual or earlier source changes, they must review those diffs and update affected docs in the current task without waiting for a separate request.
- **When coding manually:** make the same documentation updates as part of the work, preferably in the same commit. If code has already changed, ask an AI agent to review the relevant Git diff and update the affected docs.

This is a repository instruction, not a background automation: AI agents cannot monitor files or update Markdown when they are not actively working. The documentation guide maps code changes to the docs that need review.

Documentation synchronization is an instruction for contributors and active AI-agent tasks, not an automated commit check. Git hooks are not configured by this repository.

## Error Handling

FixFlow uses standard HTTP status codes to communicate API results.

| Status Code | Description                          |
| ----------- | ------------------------------------ |
| 200         | Request successful                   |
| 201         | Resource created                     |
| 400         | Bad request or validation failure    |
| 401         | Unauthorized access                  |
| 403         | Forbidden – insufficient permissions |
| 404         | Requested resource not found         |
| 409         | Conflict, such as duplicate data     |
| 500         | Internal server error                |

## Security Considerations

- Passwords are hashed before being stored.
- Protected endpoints require JWT authentication.
- Role-based authorization restricts access to specific operations.
- Request DTOs are validated.
- Environment variables are used for sensitive configuration.
- Database credentials and JWT secrets must not be committed to version control.

## Development Team

**Project:** FixFlow – Smart Complaint & Issue Resolution Management System

**Course:** CSC4161 – Advanced Programming in Web Technology

**Institution:** American International University-Bangladesh (AIUB)

**Department:** Department of Computer Science

**Semester:** Fall 2026–2027

**Section:** A

**Group Number:** 07

**Supervisor:** MD. Khairul Alam Mazumder

### Group Members

|  SL | Student ID | Name                    |
| --: | ---------- | ----------------------- |
|   1 | 23-55488-3 | MD. Arafat Rahman Samir |
|   2 | 23-55028-3 | MD. Rahat Mostakim      |
|   3 | 23-50837-1 | Nazmul Islam Sifat      |
|   4 | 23-55588-3 | Suvozit Ghosh           |

**Repository:** [GitHub – Samir201514/FixFlow](https://github.com/Samir201514/FixFlow)

---

## License

This project was developed for academic purposes as part of the CSC4161 Advanced Programming in Web Technology course.
