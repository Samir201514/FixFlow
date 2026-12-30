---
name: backend-patterns
description: Backend architecture patterns, REST API design, service and repository layers, database optimization, caching, error handling, authentication, authorization, and background processing for NestJS applications.
metadata:
  origin: ECC
---

# Backend Development Patterns

Backend architecture patterns and best practices for maintainable, secure, and scalable server-side applications.

## Project Context

- Framework: NestJS.
- Language: TypeScript with ESM imports.
- Database: PostgreSQL.
- ORM: TypeORM.
- Validation: class-validator and class-transformer.
- Authentication: JWT.
- API documentation: Swagger.
- Testing: Vitest.
- Linting: Oxlint.
- Global response interceptor and exception filter are already part of the application.

Always inspect the existing implementation before introducing a new pattern or dependency.

## When to Activate

- Designing REST API endpoints.
- Implementing controllers, services, and repositories.
- Optimizing database queries.
- Adding caching or background processing.
- Improving API validation and error handling.
- Implementing authentication and authorization.
- Reviewing logging, monitoring, and rate limiting.
- Refactoring backend architecture.

## API Design Patterns

### RESTful API Structure

Use resource-based routes and appropriate HTTP methods.

```typescript
// Resource collection
GET    /categories
POST   /categories

// Individual resource
GET    /categories/:id
PATCH  /categories/:id
DELETE /categories/:id

// Related resource actions
POST   /complaints/:id/feedback
GET    /complaints/:id/feedback
```

Guidelines:

- Use plural resource names consistently.
- Use path parameters to identify resources.
- Use query parameters for filtering, sorting, and pagination.
- Use POST for resource creation and explicit actions.
- Use PATCH for partial updates.
- Use appropriate HTTP status codes.
- Keep response structures consistent with the existing global response interceptor.
- Do not introduce a new response format for individual endpoints without a reason.

### Controller-Service-Repository Pattern

Keep responsibilities separated.

**Controller**
- Handles HTTP requests and responses.
- Uses DTOs for request validation.
- Applies guards and authorization decorators.
- Delegates business logic to services.
- Avoids direct database operations and complex business rules.

**Service**
- Implements business rules.
- Coordinates repositories and other services.
- Handles transactions when required.
- Throws appropriate NestJS exceptions.

**Repository**
- Handles database access.
- Encapsulates query construction and persistence operations.
- Avoids HTTP-specific responsibilities.

Follow the existing TypeORM repository and service patterns. Do not create unnecessary abstraction layers.

### Service Layer Example

```typescript
@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  async findAll(): Promise<Category[]> {
    return this.categoryRepository.find({
      order: { name: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Category> {
    const category = await this.categoryRepository.findOne({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException('Category not found');
    }

    return category;
  }
}
```

This is a simplified example. Match the existing service structure and entity definitions.

## Database Patterns

### Query Optimization

Select only the columns required by the operation.

```typescript
const users = await this.userRepository.find({
  select: {
    id: true,
    name: true,
    email: true,
  },
});
```

For more complex filtering, use TypeORM QueryBuilder.

```typescript
const complaints = await this.complaintRepository
  .createQueryBuilder('complaint')
  .select([
    'complaint.id',
    'complaint.title',
    'complaint.status',
  ])
  .where('complaint.status = :status', {
    status: 'open',
  })
  .orderBy('complaint.createdAt', 'DESC')
  .take(20)
  .getMany();
```

Avoid loading unnecessary relations and columns.

### N+1 Query Prevention

Avoid database queries inside loops when the same information can be fetched in batches.

```typescript
// BAD: One additional query per complaint
const complaints = await this.complaintRepository.find();

for (const complaint of complaints) {
  complaint.category = await this.categoryRepository.findOne({
    where: { id: complaint.categoryId },
  });
}
```

Prefer loading the relation in one query:

```typescript
const complaints = await this.complaintRepository.find({
  relations: {
    category: true,
  },
});
```

For complex cases, use QueryBuilder, joins, or batch queries. Choose the approach that produces the appropriate SQL and response.

### Transaction Pattern

Use TypeORM transactions when multiple database operations must succeed or fail together.

```typescript
await this.dataSource.transaction(async (manager) => {
  const complaintRepository = manager.getRepository(Complaint);
  const feedbackRepository = manager.getRepository(Feedback);

  const complaint = await complaintRepository.findOne({
    where: { id: complaintId },
  });

  if (!complaint) {
    throw new NotFoundException('Complaint not found');
  }

  const feedback = feedbackRepository.create({
    complaint,
    rating,
    comment,
  });

  await feedbackRepository.save(feedback);
});
```

Rules:

- Use the transaction-scoped EntityManager for every operation inside the transaction.
- Do not use globally injected repositories for operations that belong to the transaction.
- Keep transactions short.
- Do not make external HTTP calls while holding database locks.
- Use constraints and appropriate locking to protect important invariants.
- Handle rollback and expected database errors correctly.

## Caching Strategies

Caching is optional. Do not introduce Redis or another caching dependency without a demonstrated requirement.

### Cache-Aside Pattern

1. Check the cache.
2. Return cached data when available.
3. Fetch from the database on a cache miss.
4. Store the result with an appropriate expiration.
5. Invalidate or update cached data when the underlying resource changes.

Consider:

- Cache expiration.
- Cache invalidation.
- Stale data.
- Concurrent updates.
- Cache failures.
- Sensitive information.
- Multiple application instances.

Never assume in-memory caching is shared across instances.

## Error Handling Patterns

### Centralized Exception Handling

FixFlow already has a global exception filter.

Use appropriate NestJS exceptions in controllers and services:

```typescript
throw new NotFoundException('Complaint not found');

throw new BadRequestException('Invalid complaint data');

throw new UnauthorizedException('Invalid credentials');

throw new ForbiddenException('Access denied');

throw new ConflictException('Resource already exists');
```

Guidelines:

- Use the existing global exception filter.
- Do not implement duplicate error-response formatting inside every controller.
- Do not expose internal database errors or stack traces to API consumers.
- Preserve meaningful error messages and appropriate status codes.
- Handle unexpected errors through the existing centralized mechanism.
- Log unexpected failures without exposing secrets or sensitive user data.

### Retry with Exponential Backoff

Retry only operations that are safe to repeat.

```typescript
async function retry<T>(
  operation: () => Promise<T>,
  maxRetries = 3,
): Promise<T> {
  let lastError: unknown;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;

      if (attempt < maxRetries - 1) {
        const delay = 1000 * 2 ** attempt;

        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError;
}
```

Do not blindly retry:

- Database writes that are not idempotent.
- Payment or external side-effect operations without idempotency protection.
- Validation errors.
- Authentication or authorization failures.
- Operations that have already exceeded their deadline.

Use bounded retries, appropriate timeouts, and clear failure handling.

## Authentication and Authorization

### JWT Authentication

Use the existing NestJS authentication module, JWT strategy, and guards.

Guidelines:

- Validate tokens using the configured JWT strategy.
- Protect routes with the existing authentication guard.
- Never trust user IDs, roles, or permissions supplied directly in request bodies.
- Derive the authenticated identity from the verified request context.
- Keep secrets in environment variables or approved secret management.
- Never log tokens, passwords, password hashes, or refresh-token values.

Do not implement a separate JWT verification mechanism inside individual controllers.

### Role-Based Access Control

Use the existing role decorators and their corresponding guards.

```typescript
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRoles.ADMIN)
@Delete(':id')
remove(@Param('id', ParseIntPipe) id: number) {
  return this.categoriesService.remove(id);
}
```

Important:

- `@Roles()` alone does not enforce authorization.
- The corresponding RolesGuard must be applied.
- Authentication and authorization are separate responsibilities.
- Check resource ownership and access rules where role checks alone are insufficient.
- Apply authorization to every relevant route, including nested resource operations.

Follow existing FixFlow authorization patterns rather than introducing a second permission system.

## Validation and DTOs

Use class-validator and class-transformer with the existing global ValidationPipe.

```typescript
export class CreateCategoryDto {
  @IsString()
  @IsNotEmpty()
  name: string;
}
```

Guidelines:

- Validate all untrusted request input.
- Use separate DTOs for creation and updates when appropriate.
- Do not accept unrestricted entity objects directly from request bodies.
- Avoid exposing internal entity fields.
- Validate query parameters and route parameters.
- Use appropriate transformations and validation decorators.
- Do not introduce Zod or a second validation framework without an explicit requirement.

## Rate Limiting

Rate limiting is particularly important for authentication, password recovery, and other abuse-prone endpoints.

Guidelines:

- Use a suitable shared store or infrastructure-level limiter in multi-instance deployments.
- Do not rely on per-process in-memory counters for production rate limiting.
- Consider limits by IP address, account, and endpoint.
- Avoid revealing whether an account exists through rate-limit responses.
- Use the existing application architecture before introducing a new dependency.

Do not assume a rate-limiting integration is already configured.

## Background Jobs and Queues

Use background processing when work is long-running or should not block an HTTP response.

Possible use cases:

- Sending notification emails.
- Processing uploaded files.
- Generating reports.
- Running scheduled maintenance tasks.

Guidelines:

- Use a persistent queue or suitable job-processing system when reliability is required.
- Design jobs to be idempotent where possible.
- Handle retries and failed jobs.
- Avoid duplicate processing.
- Monitor job failures.
- Do not implement a homemade in-memory queue for production workloads.
- Do not introduce BullMQ, Redis, or another queue dependency without an actual requirement.

## Logging and Monitoring

Use NestJS logging or the existing project logging infrastructure.

```typescript
@Injectable()
export class ComplaintsService {
  private readonly logger = new Logger(ComplaintsService.name);

  async findOne(id: number): Promise<Complaint> {
    this.logger.debug(`Fetching complaint ${id}`);

    const complaint = await this.complaintRepository.findOne({
      where: { id },
    });

    if (!complaint) {
      this.logger.warn(`Complaint ${id} was not found`);
      throw new NotFoundException('Complaint not found');
    }

    return complaint;
  }
}
```

Guidelines:

- Use appropriate log levels.
- Include useful context when investigating failures.
- Avoid excessive logging in frequently executed operations.
- Never log passwords, tokens, secrets, or sensitive personal information.
- Do not expose internal stack traces in API responses.
- Avoid logging raw request bodies without reviewing their contents.

## Testing

Use the existing Vitest setup.

Prioritize tests for:

- Service business rules.
- Controller request and response behavior.
- DTO validation.
- Authentication and authorization.
- Database transaction behavior.
- Error conditions.
- Concurrent operations where relevant.

Follow Arrange-Act-Assert:

```typescript
it('should throw NotFoundException when complaint does not exist', async () => {
  complaintRepository.findOne.mockResolvedValue(null);

  await expect(service.findOne(999)).rejects.toThrow(
    NotFoundException,
  );
});
```

Use the project's existing mocking and test setup. Do not assume Jest-specific APIs are available.

## FixFlow Development Checklist

- [ ] Follow existing NestJS module, controller, service, and repository patterns.
- [ ] Use DTOs and the existing global validation pipeline.
- [ ] Apply authentication and authorization guards correctly.
- [ ] Keep business logic in services.
- [ ] Use TypeORM safely and parameterize SQL.
- [ ] Prevent N+1 queries where relevant.
- [ ] Use transaction-scoped managers for transactional operations.
- [ ] Handle expected and unexpected errors consistently.
- [ ] Protect sensitive information.
- [ ] Add or update Vitest tests.
- [ ] Run the available build, lint, and test scripts.
- [ ] Update the relevant documentation when behavior changes.

## Documentation Maintenance

For implementation or refactoring work, inspect the existing documentation and update affected files:

| Change | Documentation |
|---|---|
| Routes, DTOs, authentication | `docs/API_DOCUMENTATION.md` |
| Entities, relations, schema | `docs/DATABASE.md` |
| Business rules | `docs/BUSINESS_RULES.md` |
| Architecture | `docs/ARCHITECTURE.md` |
| Project scope | `PRD.md` |
| Setup and configuration | `README.md` |

Follow the root `AGENTS.md`, `.github/copilot-instructions.md`, and `docs/DOCUMENTATION_MAINTENANCE.md`.

## Related

- Agent: `typescript-reviewer` - TypeScript code review.
- Agent: `database-reviewer` - PostgreSQL and TypeORM review.
- Agent: `security-reviewer` - Security vulnerability review.
- Skill: `nestjs-patterns` - NestJS application patterns.
- Skill: `typescript-patterns` - TypeScript patterns.
- Skill: `postgres-patterns` - PostgreSQL patterns.
- Skill: `tdd` - Test-driven development.

---

*Adapted from ECC Backend Development Patterns.*