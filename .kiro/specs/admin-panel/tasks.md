# Implementation Plan: Admin Panel

## Overview

This plan implements the Admin Panel feature for CryptoLock by extending the Prisma schema with role and status fields, building a complete admin backend (auth, middleware, services, routes), and creating a dedicated frontend admin section with its own auth context and pages. Tasks are ordered so foundational pieces (schema, types, middleware) land first, followed by services, routes, controllers, and finally the frontend.

## Tasks

- [x] 1. Database schema and seed setup
  - [x] 1.1 Add role and status fields to Prisma schema and create migration
    - Add `role String @default("user") @db.VarChar(20)` and `status String @default("active") @db.VarChar(20)` fields to the User model in `backend/prisma/schema.prisma`
    - Add `@@index([role])` to the User model
    - Generate and apply a Prisma migration
    - _Requirements: 9.1, 9.2, 9.3, 9.4_

  - [x] 1.2 Implement Super Admin seed logic
    - Create `backend/src/config/seed.ts` with `seedSuperAdmin()` function
    - Read `ADMIN_EMAIL` and `ADMIN_PASSWORD` from environment variables
    - If either variable is missing, log a warning and return early
    - Query for existing `role = 'super_admin'` record; if found, skip
    - Otherwise hash password with bcrypt (cost 12) and insert a new user with `role: 'super_admin'`, `status: 'active'`
    - Call `seedSuperAdmin()` in `backend/src/index.ts` at startup
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

  - [x] 1.3 Write property tests for Super Admin seeding
    - **Property 1: Super Admin Seed Idempotence and Uniqueness**
    - **Property 2: Password Hashing Correctness**
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.5, 1.6**

  - [x] 1.4 Write property test for schema default values
    - **Property 17: Schema Default Values**
    - **Validates: Requirements 9.1, 9.2**

- [x] 2. Admin authentication backend
  - [x] 2.1 Create admin validators
    - Create `backend/src/validators/admin.validator.ts` with Zod schemas: `adminLoginSchema`, `adminRefreshSchema`, `userStatusSchema`, `usersQuerySchema`, `filesQuerySchema`, `auditLogsQuerySchema`
    - Follow existing validator patterns (see `auth.validator.ts`)
    - _Requirements: 2.1, 4.1, 5.1, 7.1_

  - [x] 2.2 Create admin rate limiter middleware
    - Create `backend/src/middleware/adminRateLimiter.middleware.ts`
    - In-memory store keyed by IP address: max 5 attempts per 15-minute window
    - Return 429 with appropriate message when limit exceeded
    - _Requirements: 2.7_

  - [x] 2.3 Implement admin auth service
    - Create `backend/src/services/admin-auth.service.ts`
    - Implement `login(email, password, ipAddress)`: verify email belongs to super_admin, compare password with bcrypt, generate JWT (with `role: "super_admin"`, 15min expiry) and refresh token (7d expiry), log audit events
    - Implement `refreshToken(token)`: validate refresh token, issue new token pair
    - Implement `logout(adminId, refreshToken, ipAddress)`: revoke refresh token, log audit
    - Return uniform 401 "Invalid credentials" for any credential mismatch (email or password) with constant-time comparison
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6_

  - [x] 2.4 Write property tests for admin auth service
    - **Property 3: Admin JWT Contains Role Claim**
    - **Property 4: Invalid Credentials Produce Uniform Error**
    - **Property 5: Admin Login Rate Limiting**
    - **Property 6: Admin Login Audit Logging**
    - **Validates: Requirements 2.2, 2.3, 2.5, 2.6, 2.7**

- [x] 3. Admin middleware and route protection
  - [x] 3.1 Implement admin middleware
    - Create `backend/src/middleware/admin.middleware.ts`
    - Verify JWT signature using `JWT_SECRET`, decode payload
    - Check that `role` claim equals `"super_admin"`
    - Return 401 for missing/invalid/expired tokens, 403 for valid tokens without super_admin role
    - Attach admin user info to `req.user`
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [x] 3.2 Write property tests for admin middleware
    - **Property 7: Admin Middleware Authorization**
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4**

- [x] 4. Admin services
  - [x] 4.1 Implement admin stats service
    - Create `backend/src/services/admin-stats.service.ts`
    - Query total users, total files, sum of file sizes, users registered in last 30 days, files uploaded in last 30 days
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 4.2 Implement admin user service
    - Create `backend/src/services/admin-user.service.ts`
    - `getUsers(query)`: paginated user list with search, sort, file count and total storage per user
    - `getUserById(id)`: user detail with file count, storage, status
    - `updateUserStatus(id, status, adminId, ipAddress)`: set status, revoke refresh tokens on disable, create audit log
    - Exclude `passwordHash` and token data from all responses
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9, 4.10_

  - [x] 4.3 Implement admin file service
    - Create `backend/src/services/admin-file.service.ts`
    - `getFiles(query)`: paginated file list with search (case-insensitive substring on filename), userId filter, sort
    - Exclude encryption keys, IVs, auth tags, and storage paths from responses
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6_

  - [x] 4.4 Implement admin audit service
    - Create `backend/src/services/admin-audit.service.ts`
    - `getAuditLogs(query)`: paginated audit logs ordered by timestamp descending, with filters (userId, action substring, date range) applied as AND logic
    - Validate date format; return 400 for invalid ISO 8601 dates
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [x] 4.5 Write property tests for admin services
    - **Property 8: User Status Disable/Enable Round-Trip**
    - **Property 9: User Responses Exclude Sensitive Fields**
    - **Property 10: Status Change Audit Logging**
    - **Property 11: File Search Filter Correctness**
    - **Property 12: File User Filter Correctness**
    - **Property 13: File Responses Exclude Sensitive Data**
    - **Property 14: Statistics Accuracy**
    - **Property 15: Audit Logs Ordered by Timestamp Descending**
    - **Property 16: Audit Log Filter Intersection**
    - **Validates: Requirements 4.3, 4.7, 4.8, 4.9, 4.10, 5.3, 5.4, 5.5, 6.2, 6.3, 7.2, 7.3, 7.4**

- [x] 5. Admin controller and routes
  - [x] 5.1 Implement admin controller
    - Create `backend/src/controllers/admin.controller.ts`
    - Handler functions: `adminLogin`, `adminRefresh`, `adminLogout`, `getStatistics`, `getUsers`, `getUserById`, `updateUserStatus`, `getFiles`, `getAuditLogs`
    - Each handler delegates to the appropriate service and formats the HTTP response
    - _Requirements: 2.1, 4.1, 4.4, 4.6, 5.1, 6.1, 7.1_

  - [x] 5.2 Create admin routes and register in app
    - Create `backend/src/routes/admin.routes.ts` with all routes per design (login, refresh, logout, statistics, users, users/:id, users/:id/status, files, audit-logs)
    - Apply `adminRateLimiter` to POST /login
    - Apply `adminMiddleware` to all routes except POST /login and POST /refresh
    - Apply `validate()` with appropriate schemas
    - Register `/api/admin` routes in `backend/src/app.ts`
    - _Requirements: 2.1, 3.5, 4.1, 4.4, 4.6, 5.1, 6.1, 7.1_

  - [x] 5.3 Update existing auth service to check user status on login
    - Modify `backend/src/services/auth.service.ts` to check `user.status` after finding user
    - If `status === 'disabled'`, throw `ForbiddenError('Account is disabled')`
    - _Requirements: 4.8, 9.5_

- [x] 6. Checkpoint
  - Ensure all backend tests pass, ask the user if questions arise.

- [x] 7. Frontend admin authentication
  - [x] 7.1 Create AdminAuthContext
    - Create `frontend/src/context/AdminAuthContext.tsx`
    - Separate from existing `AuthContext`; uses `adminAccessToken` / `adminRefreshToken` / `adminUser` keys in localStorage
    - Expose: `admin`, `isAuthenticated`, `isLoading`, `login`, `logout`
    - _Requirements: 8.1, 8.6_

  - [x] 7.2 Create admin API service
    - Create `frontend/src/services/admin.service.ts`
    - Axios instance with `adminAccessToken` bearer interceptor
    - Automatic token refresh on 401 using `adminRefreshToken`
    - Methods: `login`, `logout`, `refresh`, `getStatistics`, `getUsers`, `getUserById`, `updateUserStatus`, `getFiles`, `getAuditLogs`
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5_

  - [x] 7.3 Create AdminProtectedRoute component
    - Create `frontend/src/components/admin/AdminProtectedRoute.tsx`
    - Check `AdminAuthContext.isAuthenticated`; redirect to `/admin/login` if not
    - _Requirements: 3.6, 8.6_

- [x] 8. Frontend admin pages
  - [x] 8.1 Create AdminLayout with sidebar navigation
    - Create `frontend/src/components/admin/AdminLayout.tsx`
    - Sidebar links: Dashboard, Users, Files, Audit Logs
    - Logout button that calls `AdminAuthContext.logout` and redirects to `/admin/login`
    - _Requirements: 8.7, 8.8_

  - [x] 8.2 Create AdminLogin page
    - Create `frontend/src/pages/admin/AdminLogin.tsx`
    - Email and password fields, submit button
    - Call admin API service login, store tokens via AdminAuthContext
    - Display error toast on failure
    - _Requirements: 8.1, 8.10_

  - [x] 8.3 Create AdminDashboard page
    - Create `frontend/src/pages/admin/AdminDashboard.tsx`
    - Fetch and display stats cards: total users, total files, total storage, users last 30 days, files last 30 days
    - _Requirements: 8.2_

  - [x] 8.4 Create AdminUsers page and AdminUserDetail page
    - Create `frontend/src/pages/admin/AdminUsers.tsx` — searchable, sortable, paginated user table
    - Create `frontend/src/pages/admin/AdminUserDetail.tsx` — user detail view with disable/enable toggle
    - Show confirmation dialog before disabling a user
    - Display toast notifications on success/failure
    - _Requirements: 8.3, 8.9, 8.10_

  - [x] 8.5 Create AdminFiles page
    - Create `frontend/src/pages/admin/AdminFiles.tsx`
    - Searchable, sortable, paginated file table with owner info
    - Support filtering by userId
    - _Requirements: 8.4_

  - [x] 8.6 Create AdminAuditLogs page
    - Create `frontend/src/pages/admin/AdminAuditLogs.tsx`
    - Filterable (userId, action, date range), paginated audit log table
    - _Requirements: 8.5_

- [x] 9. Frontend routing integration
  - [x] 9.1 Wire admin routes into App.tsx
    - Wrap admin routes in `AdminAuthProvider`
    - Add `/admin/login` as public admin route
    - Add protected admin routes (dashboard, users, users/:id, files, audit-logs) inside `AdminProtectedRoute`
    - Use `AdminLayout` as wrapper for protected admin pages
    - _Requirements: 8.1, 8.6, 8.7_

- [x] 10. Final checkpoint
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- The backend uses the existing patterns: Express router, Zod validation middleware, Prisma for DB access, bcrypt for hashing, jsonwebtoken for JWT
- The frontend follows existing patterns: React context for auth state, Axios for API calls, react-router-dom for routing, react-toastify for notifications, Tailwind CSS for styling

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["1.2", "1.4", "2.1"] },
    { "id": 2, "tasks": ["1.3", "2.2", "2.3", "3.1"] },
    { "id": 3, "tasks": ["2.4", "3.2", "4.1", "4.2", "4.3", "4.4"] },
    { "id": 4, "tasks": ["4.5", "5.1"] },
    { "id": 5, "tasks": ["5.2", "5.3"] },
    { "id": 6, "tasks": ["7.1", "7.2"] },
    { "id": 7, "tasks": ["7.3", "8.1", "8.2"] },
    { "id": 8, "tasks": ["8.3", "8.4", "8.5", "8.6"] },
    { "id": 9, "tasks": ["9.1"] }
  ]
}
```
