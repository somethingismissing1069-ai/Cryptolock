# Design Document: Admin Panel

## Overview

The Admin Panel extends CryptoLock with a privileged Super Admin interface for system monitoring and user management. The design adds a `role` and `status` field to the existing User model, introduces a dedicated admin authentication flow (separate login endpoint with its own rate limiting), role-based middleware for protecting admin routes, and a complete frontend admin section with its own React context and routing.

Key design decisions:
- **Single Super Admin**: No role hierarchy — exactly one `super_admin` record, seeded from environment variables on startup.
- **Shared User table**: The Super Admin lives in the same `users` table with a `role` discriminator, keeping the schema simple while Prisma handles lookups efficiently via an index.
- **Separate admin login endpoint**: `/api/admin/login` is distinct from `/api/auth/login` to isolate admin authentication, enable stricter rate limiting, and produce admin-specific audit logs.
- **Dedicated frontend context**: `AdminAuthContext` is completely separated from the regular `AuthContext` to avoid accidental state leakage between user and admin sessions.

## Architecture

```mermaid
graph TB
    subgraph Frontend
        AL[Admin Login Page]
        AD[Admin Dashboard]
        AU[Admin Users Page]
        AF[Admin Files Page]
        AAL[Admin Audit Logs Page]
        AAC[AdminAuthContext]
        AAS[Admin API Service]
    end

    subgraph Backend
        AR[Admin Routes<br/>/api/admin/*]
        AM[Admin Middleware<br/>role verification]
        AC[Admin Controller]
        AServ[Admin Auth Service]
        AStatServ[Admin Stats Service]
        AUserServ[Admin User Service]
        AFileServ[Admin File Service]
        AAuditServ[Admin Audit Service]
        UR[User Repository]
        FR[File Repository]
        AuditR[Audit Repository]
        TR[Token Repository]
    end

    subgraph Database
        Users[(users table<br/>+role, +status)]
        Files[(files table)]
        AuditLogs[(audit_logs table)]
        RefreshTokens[(refresh_tokens table)]
    end

    AL --> AAS
    AD --> AAS
    AU --> AAS
    AF --> AAS
    AAL --> AAS
    AAS --> AR
    AR --> AM
    AM --> AC
    AC --> AServ
    AC --> AStatServ
    AC --> AUserServ
    AC --> AFileServ
    AC --> AAuditServ
    AServ --> UR
    AServ --> TR
    AServ --> AuditR
    AStatServ --> UR
    AStatServ --> FR
    AUserServ --> UR
    AUserServ --> TR
    AUserServ --> AuditR
    AFileServ --> FR
    AAuditServ --> AuditR
    UR --> Users
    FR --> Files
    AuditR --> AuditLogs
    TR --> RefreshTokens
```

### Request Flow

```mermaid
sequenceDiagram
    participant C as Admin Frontend
    participant R as Admin Routes
    participant MW as Admin Middleware
    participant CT as Admin Controller
    participant S as Admin Service
    participant DB as PostgreSQL

    C->>R: POST /api/admin/login {email, password}
    R->>CT: loginAdmin(req, res)
    CT->>S: authenticate(email, password, ip)
    S->>DB: Find user by email with role=super_admin
    S-->>CT: {accessToken, refreshToken}
    CT-->>C: 200 {accessToken, refreshToken, admin}

    C->>R: GET /api/admin/users (Bearer token)
    R->>MW: verifyAdminToken(req)
    MW->>MW: Decode JWT, check role=super_admin
    MW->>CT: next()
    CT->>S: getUsers(query)
    S->>DB: SELECT users with pagination
    S-->>CT: {users, total, page}
    CT-->>C: 200 {data, pagination}
```

## Components and Interfaces

### Backend Components

#### 1. Admin Auth Service (`src/services/admin-auth.service.ts`)

Handles Super Admin provisioning and authentication. Extends the existing auth patterns but is isolated from regular user auth.

```typescript
export interface IAdminAuthService {
  /** Seed Super Admin on startup if not exists */
  seedSuperAdmin(): Promise<void>;
  /** Authenticate Super Admin credentials */
  login(email: string, password: string, ipAddress: string): Promise<AdminTokenPair>;
  /** Refresh an admin access token */
  refreshToken(token: string): Promise<AdminTokenPair>;
  /** Logout and revoke refresh token */
  logout(adminId: string, refreshToken: string, ipAddress: string): Promise<void>;
}

export interface AdminTokenPair {
  accessToken: string;  // JWT with role: "super_admin", exp: 15m
  refreshToken: string; // opaque token, exp: 7d
}
```

#### 2. Admin Middleware (`src/middleware/admin.middleware.ts`)

Verifies JWT contains `role: "super_admin"` claim. Applied to all `/api/admin/*` routes except `/api/admin/login`.

```typescript
export interface AdminJwtPayload {
  sub: string;      // user ID
  email: string;
  role: "super_admin";
  iat?: number;
  exp?: number;
}

export function adminMiddleware(req: Request, res: Response, next: NextFunction): void;
```

#### 3. Admin Controller (`src/controllers/admin.controller.ts`)

Single controller file with handler functions for each admin endpoint:

```typescript
// Auth
export function adminLogin(req: Request, res: Response, next: NextFunction): Promise<void>;
export function adminRefresh(req: Request, res: Response, next: NextFunction): Promise<void>;
export function adminLogout(req: Request, res: Response, next: NextFunction): Promise<void>;

// Statistics
export function getStatistics(req: Request, res: Response, next: NextFunction): Promise<void>;

// User Management
export function getUsers(req: Request, res: Response, next: NextFunction): Promise<void>;
export function getUserById(req: Request, res: Response, next: NextFunction): Promise<void>;
export function updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void>;

// File Overview
export function getFiles(req: Request, res: Response, next: NextFunction): Promise<void>;

// Audit Logs
export function getAuditLogs(req: Request, res: Response, next: NextFunction): Promise<void>;
```

#### 4. Admin Routes (`src/routes/admin.routes.ts`)

```typescript
// POST   /api/admin/login           — no middleware (public)
// POST   /api/admin/refresh         — no middleware (public)
// POST   /api/admin/logout          — adminMiddleware
// GET    /api/admin/statistics      — adminMiddleware
// GET    /api/admin/users           — adminMiddleware
// GET    /api/admin/users/:id       — adminMiddleware
// PATCH  /api/admin/users/:id/status — adminMiddleware
// GET    /api/admin/files           — adminMiddleware
// GET    /api/admin/audit-logs      — adminMiddleware
```

#### 5. Admin Services

**Admin Stats Service** (`src/services/admin-stats.service.ts`):
```typescript
export interface SystemStatistics {
  totalUsers: number;
  totalFiles: number;
  totalStorageBytes: bigint;
  usersLast30Days: number;
  filesLast30Days: number;
}

export interface IAdminStatsService {
  getStatistics(): Promise<SystemStatistics>;
}
```

**Admin User Service** (`src/services/admin-user.service.ts`):
```typescript
export interface UserListQuery {
  search?: string;
  sortBy?: 'name' | 'email' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface UserListItem {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
  fileCount: number;
  totalStorage: bigint;
  status: string;
}

export interface UserDetail extends UserListItem {
  updatedAt: Date;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface IAdminUserService {
  getUsers(query: UserListQuery): Promise<PaginatedResult<UserListItem>>;
  getUserById(id: string): Promise<UserDetail>;
  updateUserStatus(id: string, status: 'active' | 'disabled', adminId: string, ipAddress: string): Promise<void>;
}
```

**Admin File Service** (`src/services/admin-file.service.ts`):
```typescript
export interface FileListQuery {
  search?: string;
  userId?: string;
  sortBy?: 'name' | 'size' | 'date' | 'owner';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface FileListItem {
  id: string;
  originalFilename: string;
  fileSize: bigint;
  mimeType: string;
  createdAt: Date;
  ownerEmail: string;
}

export interface IAdminFileService {
  getFiles(query: FileListQuery): Promise<PaginatedResult<FileListItem>>;
}
```

**Admin Audit Service** (`src/services/admin-audit.service.ts`):
```typescript
export interface AuditLogQuery {
  userId?: string;
  action?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditLogItem {
  id: string;
  userId: string | null;
  action: string;
  resourceType: string;
  resourceId: string;
  ipAddress: string;
  timestamp: Date;
}

export interface IAdminAuditService {
  getAuditLogs(query: AuditLogQuery): Promise<PaginatedResult<AuditLogItem>>;
}
```

#### 6. Admin Validators (`src/validators/admin.validator.ts`)

Zod schemas for request validation:

```typescript
export const adminLoginSchema;       // { email: z.string().email(), password: z.string().min(1) }
export const adminRefreshSchema;     // { refreshToken: z.string().min(1) }
export const userStatusSchema;       // { status: z.enum(['active', 'disabled']) }
export const usersQuerySchema;       // search, sortBy, sortOrder, page, pageSize
export const filesQuerySchema;       // search, userId, sortBy, sortOrder, page, pageSize
export const auditLogsQuerySchema;   // userId, action, startDate, endDate, page, pageSize
```

### Frontend Components

#### 1. Admin Auth Context (`src/context/AdminAuthContext.tsx`)

Completely separate from `AuthContext` — uses `adminAccessToken` / `adminRefreshToken` keys in localStorage.

```typescript
export interface AdminUser {
  id: string;
  email: string;
  role: 'super_admin';
}

export interface AdminAuthContextType {
  admin: AdminUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}
```

#### 2. Admin API Service (`src/services/admin.service.ts`)

Axios instance with `adminAccessToken` interceptor and refresh logic, calling `/api/admin/*` endpoints.

#### 3. Admin Pages

| Page | Route | Description |
|------|-------|-------------|
| `AdminLogin` | `/admin/login` | Email/password form |
| `AdminDashboard` | `/admin/dashboard` | Stats cards, recent activity |
| `AdminUsers` | `/admin/users` | Searchable, paginated user table |
| `AdminUserDetail` | `/admin/users/:id` | Single user detail + status toggle |
| `AdminFiles` | `/admin/files` | Searchable, paginated file table |
| `AdminAuditLogs` | `/admin/audit-logs` | Filterable, paginated log table |

#### 4. Admin Layout & Navigation (`src/components/admin/AdminLayout.tsx`)

Sidebar with links: Dashboard, Users, Files, Audit Logs, Logout button. Wraps all admin pages.

#### 5. Admin Protected Route (`src/components/admin/AdminProtectedRoute.tsx`)

Checks `AdminAuthContext.isAuthenticated`; redirects to `/admin/login` if unauthenticated.

## Data Models

### Prisma Schema Changes

```prisma
model User {
  id           String   @id @default(uuid()) @db.Uuid
  email        String   @unique @db.VarChar(255)
  passwordHash String   @map("password_hash") @db.VarChar(255)
  name         String   @db.VarChar(100)
  role         String   @default("user") @db.VarChar(20)
  status       String   @default("active") @db.VarChar(20)
  createdAt    DateTime @default(now()) @map("created_at")
  updatedAt    DateTime @updatedAt @map("updated_at")

  files         File[]
  refreshTokens RefreshToken[]
  sessions      UserSession[]
  auditLogs     AuditLog[]

  @@index([role])
  @@map("users")
}
```

**Migration SQL:**
```sql
ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'active';
CREATE INDEX idx_users_role ON users(role);
```

### Admin JWT Payload

```typescript
{
  sub: string;        // user UUID
  email: string;
  role: "super_admin";
  iat: number;
  exp: number;        // 15 minutes from issue
}
```

### Rate Limiting Store (In-Memory)

```typescript
// Key: IP address, Value: { attempts: number, windowStart: timestamp }
// Max 5 attempts per IP per 15-minute window
interface AdminLoginAttempt {
  count: number;
  windowStart: number;
}
```

### Super Admin Seed Logic

On application startup (`src/index.ts` or a dedicated `src/config/seed.ts`):

1. Read `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `process.env`
2. If either is missing → log warning, skip seeding
3. Query `users` table for `role = 'super_admin'`
4. If exists → skip (don't modify password)
5. If not → hash password (bcrypt, cost 12), insert record with `role: 'super_admin'`, `status: 'active'`

### Integration with Existing Auth

The existing `AuthService.login()` must be extended to check `user.status`:
- If `status === 'disabled'` → throw `ForbiddenError('Account is disabled')`
- This applies to regular users only (admin uses a separate login endpoint)

The existing `authMiddleware` remains unchanged — it only verifies JWT signature and attaches `{id, email}` to `req.user`. Admin routes use a separate `adminMiddleware` that additionally checks the `role` claim.

## Error Handling

| Scenario | HTTP Status | Response Body |
|----------|-------------|---------------|
| Missing/invalid JWT on admin routes | 401 | `{ error: "Unauthorized", message: "..." }` |
| Valid JWT but role ≠ super_admin | 403 | `{ error: "Forbidden", message: "Insufficient permissions" }` |
| Invalid admin credentials | 401 | `{ error: "Unauthorized", message: "Invalid credentials" }` |
| Admin login rate limited | 429 | `{ error: "TooManyRequests", message: "Too many login attempts..." }` |
| User not found (GET /users/:id) | 404 | `{ error: "NotFound", message: "User not found" }` |
| Invalid status value | 400 | `{ error: "ValidationError", message: "..." }` |
| Invalid date format in audit query | 400 | `{ error: "ValidationError", message: "Invalid date format" }` |
| Disabled user login attempt | 403 | `{ error: "Forbidden", message: "Account is disabled" }` |

Error responses follow the existing `errorHandler` middleware pattern with `statusCode`, `error`, and `message` fields.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Super Admin Seed Idempotence and Uniqueness

*For any* initial database state (empty, or with an existing super_admin record), calling `seedSuperAdmin()` any number of times should result in exactly one record with `role = "super_admin"` in the database, and if a super_admin already existed, its password hash should remain unchanged.

**Validates: Requirements 1.1, 1.3, 1.5, 1.6**

### Property 2: Password Hashing Correctness

*For any* valid password string used for Super Admin provisioning, the stored password hash should be a valid bcrypt hash with a cost factor of at least 12, and `bcrypt.compare(originalPassword, storedHash)` should return `true`.

**Validates: Requirements 1.2**

### Property 3: Admin JWT Contains Role Claim

*For any* successful admin login with valid Super Admin credentials, the returned access token when decoded should contain a `role` field equal to `"super_admin"` and an expiration time within 15 minutes of the issued-at time.

**Validates: Requirements 2.2**

### Property 4: Invalid Credentials Produce Uniform Error

*For any* login attempt with either an incorrect email or incorrect password (or both), the Admin Auth Service should return the same error message "Invalid credentials" with status 401, without distinguishing whether the email or password was incorrect.

**Validates: Requirements 2.3**

### Property 5: Admin Login Rate Limiting

*For any* IP address, after 5 failed admin login attempts within a 15-minute window, all subsequent login attempts from that IP within the same window should be rejected with a 429 status, regardless of whether the credentials are valid.

**Validates: Requirements 2.7**

### Property 6: Admin Login Audit Logging

*For any* admin login attempt (successful or failed), an audit log record should be created with action `"admin.login"` (success) or `"admin.login_failed"` (failure), the correct IP address, and the admin user ID (for success) or null userId (for failure).

**Validates: Requirements 2.5, 2.6**

### Property 7: Admin Middleware Authorization

*For any* request to a protected `/api/admin/*` endpoint, the admin middleware should: pass the request if and only if it carries a valid, non-expired JWT with `role = "super_admin"`; return 401 for missing, invalid, or expired tokens; and return 403 for valid tokens without the `super_admin` role.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4**

### Property 8: User Status Disable/Enable Round-Trip

*For any* active user, after disabling them: (a) their status should be `"disabled"`, (b) all their active refresh tokens should be revoked, and (c) login with valid credentials should return 403. After re-enabling the same user: (d) their status should be `"active"`, and (e) login with valid credentials should succeed.

**Validates: Requirements 4.7, 4.8, 4.9**

### Property 9: User Responses Exclude Sensitive Fields

*For any* user returned in the admin user list or detail response, the response object should never contain `passwordHash`, `tokenHash`, or any refresh token data.

**Validates: Requirements 4.3**

### Property 10: Status Change Audit Logging

*For any* user status change (disable or enable), an audit log record should be created with action `"admin.user_status_change"`, the target user ID, the new status value, and the admin user ID who performed the action.

**Validates: Requirements 4.10**

### Property 11: File Search Filter Correctness

*For any* search query string and set of files in the database, all files returned in the search results should have an `originalFilename` that contains the search query as a case-insensitive substring.

**Validates: Requirements 5.4**

### Property 12: File User Filter Correctness

*For any* userId filter parameter, all files returned in the response should belong to the user with that specific userId.

**Validates: Requirements 5.5**

### Property 13: File Responses Exclude Sensitive Data

*For any* file returned in the admin file list response, the response object should never contain `encryptionKey`, `iv`, `authTag`, or `storagePath` fields.

**Validates: Requirements 5.3**

### Property 14: Statistics Accuracy

*For any* database state, the statistics endpoint should return: `totalUsers` equal to the count of user records, `totalFiles` equal to the count of file records, and `totalStorageBytes` equal to the sum of all file `fileSize` values.

**Validates: Requirements 6.2, 6.3**

### Property 15: Audit Logs Ordered by Timestamp Descending

*For any* audit log query result with more than one record, each record's timestamp should be greater than or equal to the timestamp of the record that follows it in the list.

**Validates: Requirements 7.2**

### Property 16: Audit Log Filter Intersection

*For any* combination of filter parameters (userId, action substring, startDate, endDate), all returned audit log records should satisfy every specified filter condition simultaneously (AND logic), and any record with an action field containing the action filter substring should be included.

**Validates: Requirements 7.3, 7.4**

### Property 17: Schema Default Values

*For any* user created without explicitly setting role or status fields, the role should default to `"user"` and the status should default to `"active"`.

**Validates: Requirements 9.1, 9.2**

## Testing Strategy

### Unit Tests

- **Admin Auth Service**: Test seeding logic (creates/skips), login (valid/invalid/rate-limited), JWT generation with role claim
- **Admin Middleware**: Test valid admin JWT passes, missing token returns 401, non-admin role returns 403, expired token returns 401
- **Admin User Service**: Test pagination, search filtering, status updates, token revocation on disable
- **Admin File Service**: Test pagination, search, userId filter, excluded fields
- **Admin Audit Service**: Test pagination, date range filtering, action prefix matching
- **Admin Validators**: Test schema validation for all request shapes
- **Frontend Components**: Render tests for admin pages, routing guards, confirmation dialogs

### Property-Based Tests

Library: **fast-check** (compatible with the project's Vitest setup)
Configuration: Minimum 100 iterations per property test.
Tag format: **Feature: admin-panel, Property {N}: {title}**

Each correctness property above should be implemented as a single property-based test:
- Properties 1, 2, 17: Test against database/repository mocks with generated user data
- Properties 3, 4, 5, 6: Test admin auth service with generated credentials and IP addresses
- Property 7: Test middleware with generated JWT payloads (valid/invalid/expired/wrong-role)
- Properties 8, 9, 10: Test user service with generated user records and status transitions
- Properties 11, 12, 13: Test file service with generated file records and search queries
- Property 14: Test statistics service with generated database states
- Properties 15, 16: Test audit service with generated audit records and filter combinations

### Integration Tests

- Full admin login flow with seeded Super Admin against real database
- Protected route returns 401/403 for unauthorized access
- User disable → subsequent login rejected → re-enable → login succeeds
- Pagination boundaries and edge cases with real database
- Statistics accuracy with populated test data
- Rate limiting behavior with sequential requests

