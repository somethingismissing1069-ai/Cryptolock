# Implementation Plan: CryptoLock

## Overview

CryptoLock is a secure file encryption and storage web application. Implementation follows a module-by-module approach: project setup, database schema, backend core, authentication, file upload, encryption, storage, file management APIs, frontend UI, dashboard, integration, Docker, testing, and deployment. The backend uses Node.js/Express/TypeScript with Prisma ORM; the frontend uses React/Vite/Tailwind CSS/TypeScript.

## Tasks

- [x] 1. Project setup and folder structure
  - [x] 1.1 Initialize backend project with TypeScript and Express
    - Create `backend/` directory with `package.json`, `tsconfig.json`
    - Install dependencies: express, typescript, prisma, @prisma/client, zod, bcrypt, jsonwebtoken, helmet, cors, express-rate-limit, multer, uuid, dotenv, winston
    - Install dev dependencies: vitest, fast-check, @types/express, @types/bcrypt, @types/jsonwebtoken, @types/multer, ts-node, nodemon
    - Create directory structure: `src/config/`, `src/controllers/`, `src/services/`, `src/repositories/`, `src/middleware/`, `src/validators/`, `src/routes/`, `src/storage/`, `src/utils/`, `src/types/`
    - _Requirements: 18.1, 18.2, 18.3_

  - [x] 1.2 Initialize frontend project with Vite, React, and Tailwind CSS
    - Create `frontend/` directory using Vite React-TS template
    - Install dependencies: react-router-dom, axios, react-hook-form, react-toastify, @heroicons/react, tailwindcss, postcss, autoprefixer
    - Configure Tailwind CSS with `tailwind.config.js` and PostCSS
    - Create directory structure: `src/pages/`, `src/components/`, `src/hooks/`, `src/services/`, `src/context/`, `src/utils/`
    - _Requirements: 18.4, 18.5, 14.1, 14.2_

  - [x] 1.3 Create shared configuration files
    - Create root `docker-compose.yml` placeholder
    - Create `.env.example` with all required environment variables documented
    - Create `.gitignore` for both frontend and backend
    - _Requirements: 16.2, 16.8_


- [x] 2. Database schema and Prisma configuration
  - [x] 2.1 Define Prisma schema with all models
    - Initialize Prisma in `backend/prisma/schema.prisma`
    - Define User, File, EncryptionMetadata, RefreshToken, UserSession, and AuditLog models with all fields, types, constraints, and relations per the design
    - Configure cascade deletes: User → File, RefreshToken, UserSession, AuditLog; File → EncryptionMetadata
    - Add indexes on: User.email, File.user_id, RefreshToken.token_hash, RefreshToken.user_id, UserSession.token_hash, UserSession.user_id, AuditLog.user_id, EncryptionMetadata.file_id
    - _Requirements: 12.1, 12.2, 12.3, 12.4, 12.5, 12.6, 12.7, 12.8, 12.9, 12.10_

  - [x] 2.2 Create Prisma client initialization module
    - Create `src/config/database.ts` with singleton PrismaClient instance
    - Add connection error handling and graceful shutdown hooks
    - _Requirements: 12.10_

  - [x] 2.3 Generate initial migration
    - Run `prisma migrate dev` to generate the initial migration file
    - Verify migration applies cleanly to a fresh PostgreSQL database
    - _Requirements: 12.10_


- [x] 3. Backend initialization and core infrastructure
  - [x] 3.1 Create environment configuration and validation
    - Create `src/config/env.ts` with Zod schema to validate all required environment variables (DATABASE_URL, JWT_SECRET, JWT_EXPIRY, REFRESH_TOKEN_EXPIRY, MASTER_ENCRYPTION_KEY, CORS_ORIGIN, LOG_LEVEL, STORAGE_PATH, PORT)
    - Exit with non-zero code and stderr message if any required variable is missing or empty
    - _Requirements: 16.2, 16.3, 16.4_

  - [x] 3.2 Create Express app setup with middleware stack
    - Create `src/app.ts` with Express app initialization
    - Apply middleware in order: request ID, helmet, CORS, JSON parser, rate limiters, routes, 404 handler, global error handler
    - _Requirements: 11.1, 11.2, 15.13, 15.14_

  - [x] 3.3 Create custom error classes and global error handler
    - Create `src/utils/errors.ts` with AppError, ValidationError, AuthenticationError, ForbiddenError, NotFoundError, RateLimitError, ServiceUnavailableError
    - Create `src/middleware/errorHandler.middleware.ts` implementing global catch-all that returns consistent JSON error structure `{ error, message, statusCode }` with request ID
    - Ensure no stack traces, file paths, DB queries, or crypto params leak in responses
    - _Requirements: 15.12, 17.1, 17.4_

  - [x] 3.4 Create structured logger
    - Create `src/utils/logger.ts` using Winston with structured JSON format
    - Include ISO 8601 timestamps, error type, message, request context
    - Configure log level from environment variable, default to "info"
    - Ensure sensitive values (keys, tokens, passwords) are never logged
    - _Requirements: 17.2, 17.3, 17.5, 17.6_

  - [x] 3.5 Create request ID middleware
    - Create `src/middleware/requestId.middleware.ts` that generates or extracts X-Request-Id header on each request and includes it in all responses
    - _Requirements: 15.14_

  - [x] 3.6 Create constants and app-wide configuration
    - Create `src/config/constants.ts` with file size limits (50MB), allowed MIME types, pagination defaults (20 items, max 100), token expiry values, password rules, filename limits
    - _Requirements: 7.5, 7.6, 10.8_


- [x] 4. Authentication module and JWT implementation
  - [x] 4.1 Create Zod validation schemas for auth endpoints
    - Create `src/validators/auth.validator.ts` with schemas for register (email, password, name), login (email, password), refresh (refreshToken), changePassword, forgotPassword, resetPassword
    - Password schema: 8-128 chars, uppercase, lowercase, digit, special character with specific error messages per rule
    - Email schema: valid format, max 255 chars
    - _Requirements: 1.3, 1.4, 1.5, 2.3, 5.3_

  - [x]* 4.2 Write property tests for password and email validation
    - **Property 5: Password Validation Identifies Rule Violations**
    - **Property 6: Email Validation Rejects Invalid Formats**
    - **Validates: Requirements 1.3, 1.4, 2.3, 5.3**

  - [x] 4.3 Create user repository
    - Create `src/repositories/user.repository.ts` with methods: create, findByEmail, findById, updatePassword, updateProfile
    - Use Prisma client for all data access
    - _Requirements: 12.1_

  - [x] 4.4 Create token repository
    - Create `src/repositories/token.repository.ts` with methods: create, findByHash, revoke, revokeAllForUser, deleteExpired
    - _Requirements: 12.4_

  - [x] 4.5 Create audit repository
    - Create `src/repositories/audit.repository.ts` with methods: log (create audit entry with userId, action, resourceType, resourceId, ipAddress, timestamp)
    - _Requirements: 12.5_

  - [x] 4.6 Implement auth service
    - Create `src/services/auth.service.ts` implementing IAuthService interface
    - Implement register: validate input, check email uniqueness, hash password (bcrypt cost 12+), create user, audit log
    - Implement login: validate input, find user, compare password with constant-time response for invalid email/password, issue JWT (15min) + refresh token (7 days), store refresh token hash, audit log
    - Implement logout: revoke refresh token, audit log
    - Implement refreshToken: validate token hash, detect reuse (revoke all if reused), rotate token, issue new pair
    - Implement changePassword: verify current password, validate new password, update hash, rate limit (5 attempts/15min)
    - Implement forgotPassword: generate single-use reset token (15min expiry), rate limit (5 requests/60min per email), constant-time response
    - Implement resetPassword: validate reset token, update password, invalidate token
    - _Requirements: 1.1, 1.2, 1.6, 1.7, 2.1, 2.2, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9, 5.10_

  - [x] 4.7 Create auth middleware (JWT verification)
    - Create `src/middleware/auth.middleware.ts` that extracts JWT from Authorization header, verifies signature and expiry, attaches user to request object
    - Return 401 for missing, invalid, or expired tokens
    - _Requirements: 3.4, 6.3_

  - [x] 4.8 Create rate limiter middleware
    - Create `src/middleware/rateLimiter.middleware.ts` with auth rate limiter (10 req/min per IP) and upload rate limiter (30 req/min per user)
    - Return 429 with Retry-After header when exceeded
    - _Requirements: 11.3, 11.4, 11.5, 11.6_

  - [x] 4.9 Create validation middleware
    - Create `src/middleware/validation.middleware.ts` that validates request bodies against Zod schemas
    - Return 400 with field-level error details on failure
    - Reject requests with unexpected Content-Type headers
    - _Requirements: 11.7, 11.8, 11.9_

  - [x] 4.10 Create auth controller and routes
    - Create `src/controllers/auth.controller.ts` with handlers for register, login, logout, refresh, changePassword, forgotPassword, resetPassword
    - Create `src/routes/auth.routes.ts` mapping POST /api/auth/register, POST /api/auth/login, POST /api/auth/logout, POST /api/auth/refresh, POST /api/auth/change-password, POST /api/auth/forgot-password, POST /api/auth/reset-password
    - Apply auth rate limiter to login and register routes
    - _Requirements: 15.1, 15.2, 15.3, 15.4_

  - [x] 4.11 Create user controller and routes
    - Create `src/controllers/user.controller.ts` with handlers for getProfile, updateProfile
    - Create `src/routes/user.routes.ts` mapping GET /api/user/profile, PUT /api/user/profile
    - Return profile data excluding password_hash, encryption keys, token hashes, internal IDs
    - Include storage usage calculation (sum of original file sizes)
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 15.5_

  - [x]* 4.12 Write property tests for token rotation and reuse detection
    - **Property 10: Token Rotation Invalidates Previous Token**
    - **Property 11: Token Reuse Detection Revokes All Sessions**
    - **Property 12: Invalid Tokens Are Rejected**
    - **Validates: Requirements 4.4, 4.5, 3.4, 4.3, 5.7**

  - [x]* 4.13 Write property test for security-sensitive response indistinguishability
    - **Property 13: Security-Sensitive Responses Are Indistinguishable**
    - **Validates: Requirements 2.2, 5.5**


- [x] 5. Checkpoint - Backend core and auth
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. File upload module
  - [x] 6.1 Create file validation utilities
    - Create `src/utils/filename.utils.ts` with `sanitizeFilename` and `isValidFilename` functions
    - `sanitizeFilename`: remove path separators, traversal sequences, non-printable chars, truncate to 255 chars, default to 'unnamed_file'
    - `isValidFilename`: allow alphanumeric, hyphens, underscores, dots, spaces; length 1-255
    - _Requirements: 7.9, 10.1_

  - [x]* 6.2 Write property tests for filename utilities
    - **Property 7: Filename Sanitization Removes Dangerous Content**
    - **Property 8: Filename Validation Enforces Naming Rules**
    - **Validates: Requirements 7.9, 10.1, 10.2**

  - [x] 6.3 Create file validator schemas
    - Create `src/validators/file.validator.ts` with Zod schemas for file upload validation (size ≤ 50MB, MIME type in allowlist, batch ≤ 20 files), rename validation (filename format and length)
    - _Requirements: 7.5, 7.6, 7.7, 7.8, 10.1, 10.2_

  - [x]* 6.4 Write property test for MIME type validation
    - **Property 18: MIME Type Validation Against Allowlist**
    - **Validates: Requirements 7.6**

  - [x] 6.5 Configure Multer for multipart file handling
    - Set up Multer with memory storage (files processed in-memory before encryption)
    - Configure limits: 50MB max file size, 20 files max per request
    - Apply file filter for MIME type allowlist
    - _Requirements: 7.2, 7.5, 7.6_


- [x] 7. AES-256 encryption module
  - [x] 7.1 Implement encryption service
    - Create `src/services/encryption.service.ts` implementing IEncryptionService
    - `encrypt`: generate 32-byte AES-256 key (CSPRNG), generate 16-byte IV (CSPRNG), encrypt content with AES-256-GCM, envelope-encrypt key and IV with master key, return EncryptionResult
    - `decrypt`: decrypt key/IV with master key, decrypt content with AES-256-GCM using auth tag verification, return plaintext Buffer
    - Master key loaded from environment variable, validated at construction (64-char hex)
    - Throw if master key unavailable; never write plaintext to disk
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.8, 8.9, 9.4_

  - [x]* 7.2 Write property tests for encryption
    - **Property 1: Encryption Round-Trip**
    - **Property 2: Unique Encryption Parameters Per File**
    - **Property 3: Encrypted Data Differs From Plaintext**
    - **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.6, 9.4**

- [x] 8. Secure storage module
  - [x] 8.1 Implement storage interface and local storage provider
    - Create `src/storage/storage.interface.ts` with IStorageProvider interface (save, retrieve, delete, exists)
    - Create `src/storage/local.storage.ts` implementing IStorageProvider
    - `save`: write encrypted data to configured directory with UUID v4 filename, return StorageIdentifier
    - `retrieve`: read file by identifier, throw if not found
    - `delete`: remove file by identifier, throw if not found
    - `exists`: check file existence, return boolean
    - Validate storage directory exists and is writable at initialization
    - Handle disk space errors and permission errors without partial writes
    - Create `src/storage/index.ts` exporting factory function for DI
    - _Requirements: 13.1, 13.2, 13.3, 13.4, 13.5, 13.6, 13.7_

  - [x]* 8.2 Write property test for storage round-trip
    - **Property 4: Storage Round-Trip**
    - **Validates: Requirements 13.1**


- [x] 9. File management APIs
  - [x] 9.1 Create file repository
    - Create `src/repositories/file.repository.ts` with methods: create, findById, findByIdAndUser, findByUserWithFilters (search, sort, paginate), updateFilename, delete, checkDuplicateFilename, sumFileSizesByUser
    - Implement case-insensitive substring search on filename
    - Implement sort by name, size, date with asc/desc direction (default: date desc)
    - Implement pagination with configurable page size (1-100, default 20)
    - _Requirements: 10.5, 10.6, 10.7, 10.8, 12.2_

  - [x] 9.2 Implement file service
    - Create `src/services/file.service.ts` implementing IFileService
    - `upload`: validate files (size, MIME, filename), sanitize filename, encrypt via EncryptionService, store via StorageProvider, save metadata + encryption metadata to DB, audit log, return FileUploadResult[]
    - `getFile`: verify ownership, return metadata (403 if not owner)
    - `downloadFile`: verify ownership, retrieve encrypted data from storage, decrypt in memory, return buffer + filename + mimeType, audit log, never persist decrypted data to disk
    - `listFiles`: query by user with search/sort/pagination
    - `renameFile`: verify ownership, validate new filename, check duplicate, update DB
    - `deleteFile`: verify ownership, atomic delete (DB transaction for metadata + encryption_metadata, then storage), audit log, rollback on partial failure
    - Handle batch upload: process each file individually, return per-file success/failure
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11, 8.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8, 10.9, 10.10_

  - [x] 9.3 Create file controller and routes
    - Create `src/controllers/file.controller.ts` with handlers: upload, listFiles, getFile, downloadFile, renameFile, deleteFile
    - Create `src/routes/file.routes.ts` mapping:
      - POST /api/files/upload (multipart, auth required, upload rate limiter)
      - GET /api/files (auth required, query params: search, sortBy, sortOrder, page, pageSize)
      - GET /api/files/:id (auth required)
      - GET /api/files/:id/download (auth required)
      - PUT /api/files/:id (auth required, JSON body with filename)
      - DELETE /api/files/:id (auth required)
    - Set Content-Type and Content-Disposition headers on download response
    - _Requirements: 15.6, 15.7, 15.8, 15.9, 15.10, 15.11_

  - [x]* 9.4 Write property tests for file access ownership
    - **Property 9: File Access Enforces Ownership**
    - **Validates: Requirements 9.1, 9.2, 10.5, 10.9**

  - [x]* 9.5 Write property tests for search, sort, and pagination
    - **Property 15: Search Filters by Case-Insensitive Substring**
    - **Property 16: Sort Orders Results Correctly**
    - **Property 17: Pagination Returns Correct Subsets**
    - **Validates: Requirements 10.6, 10.7, 10.8**


- [x] 10. Checkpoint - Backend APIs complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 11. Frontend UI implementation
  - [x] 11.1 Create API client and auth context
    - Create `src/services/api.ts` with Axios instance, request interceptor (attach JWT), response interceptor (handle 401, attempt token refresh)
    - Create `src/services/auth.service.ts` with login, register, logout, refresh, changePassword, forgotPassword, resetPassword API calls
    - Create `src/services/file.service.ts` with upload, listFiles, getFile, downloadFile, renameFile, deleteFile API calls
    - Create `src/context/AuthContext.tsx` with auth state management, token storage (localStorage), auto-refresh logic
    - _Requirements: 14.2, 14.6_

  - [x] 11.2 Create routing and protected route component
    - Create `src/App.tsx` with React Router configuration for all pages
    - Create `src/components/ProtectedRoute.tsx` that redirects unauthenticated users to login, preserving original URL for post-login redirect
    - Define routes: /, /login, /register, /dashboard, /upload, /files, /profile, /settings, /404
    - _Requirements: 14.1, 14.2, 14.6_

  - [x] 11.3 Create Landing, Login, and Register pages
    - Create `src/pages/Landing.tsx` with hero section and CTA
    - Create `src/pages/Login.tsx` with React Hook Form, email/password fields, validation, error display, toast notifications
    - Create `src/pages/Register.tsx` with React Hook Form, email/password/name fields, password rules display, validation, toast notifications
    - Apply Tailwind CSS responsive styling (320px to 2560px)
    - _Requirements: 14.1, 14.5, 14.10_

  - [x] 11.4 Create Upload page with drag-and-drop
    - Create `src/pages/Upload.tsx` with file upload form
    - Create `src/components/UploadDropZone.tsx` with drag-and-drop support and click-to-browse
    - Create `src/components/ProgressBar.tsx` showing upload percentage per file (updated every 2 seconds minimum)
    - Support multiple file selection (max 20 files) and folder upload
    - Display toast notifications for success/error per file
    - _Requirements: 14.3, 14.4, 14.5, 7.2, 7.4_

  - [x] 11.5 Create File Manager page
    - Create `src/pages/FileManager.tsx` with file listing grid/list view
    - Create `src/components/FileCard.tsx` displaying filename, size, date, encryption status
    - Create `src/components/SearchBar.tsx` with text input for filename filtering
    - Create `src/components/SortControl.tsx` with sort field (name, size, date) and direction toggle
    - Create `src/components/Pagination.tsx` with page navigation and configurable page size
    - Create `src/components/FilePreview.tsx` for inline preview of images (JPEG, PNG, GIF, WebP), PDFs, and plain text
    - Implement rename and delete actions with confirmation dialogs
    - _Requirements: 14.8, 14.9, 14.10_

  - [x] 11.6 Create Profile and Settings pages
    - Create `src/pages/Profile.tsx` displaying user info (email, name, member since, storage usage)
    - Create `src/pages/Settings.tsx` with change password form
    - Create `src/pages/NotFound.tsx` for 404 routes
    - _Requirements: 14.1, 6.1, 6.4_


- [x] 12. Dashboard implementation
  - [x] 12.1 Create Dashboard page with statistics and recent files
    - Create `src/pages/Dashboard.tsx` displaying:
      - Total file count
      - Total storage used in human-readable format (KB, MB, GB)
      - 5 most recently uploaded files with encryption status indicator
      - Storage usage chart (bar or donut)
      - User information (name, email, member since)
    - Create `src/hooks/useFiles.ts` for file data fetching and caching
    - Create `src/hooks/useAuth.ts` for auth state access
    - Create `src/utils/format.ts` with formatFileSize and formatDate utilities
    - _Requirements: 14.7_

- [x] 13. Integration and wiring
  - [x] 13.1 Wire backend server entry point
    - Create `src/server.ts` as the main entry point that initializes env config, database connection, storage provider, services with dependency injection, and starts Express server
    - Implement graceful shutdown on SIGTERM/SIGINT
    - _Requirements: 18.3, 16.3_

  - [x] 13.2 Wire all routes into Express app
    - Register auth routes, file routes, and user routes in `src/app.ts`
    - Add 404 catch-all route returning standard error JSON
    - Apply security middleware: Helmet (X-Content-Type-Options, X-Frame-Options, HSTS), CORS (configured origin, methods, headers)
    - _Requirements: 11.1, 11.2, 15.13_

  - [x] 13.3 Implement XSS sanitization utility
    - Create `src/utils/sanitize.ts` with HTML entity encoding for user-supplied strings
    - Apply to all user-facing string outputs in responses
    - _Requirements: 11.10_

  - [x]* 13.4 Write property tests for XSS sanitization and request validation
    - **Property 19: Request Validation Rejects Malformed Input**
    - **Property 20: XSS Sanitization Encodes HTML Entities**
    - **Validates: Requirements 11.7, 11.8, 11.9, 11.10**

  - [x]* 13.5 Write property test for sensitive data exposure
    - **Property 14: Sensitive Data Never Exposed in Outputs**
    - **Validates: Requirements 6.2, 17.1, 17.4, 17.5**


- [x] 14. Checkpoint - Full application wired
  - Ensure all tests pass, ask the user if questions arise.

- [x] 15. Docker configuration
  - [x] 15.1 Create backend Dockerfile
    - Multi-stage build: install deps → build TypeScript → production image (node:alpine)
    - Final image must be under 200 MB uncompressed
    - Copy only compiled JS and production node_modules
    - _Requirements: 16.5_

  - [x] 15.2 Create frontend Dockerfile
    - Multi-stage build: install deps → Vite build → Nginx image serving static assets
    - Copy built files to Nginx html directory
    - _Requirements: 16.6_

  - [x] 15.3 Create Nginx configuration
    - Create `frontend/nginx.conf` with reverse proxy routing: `/api/*` → backend, `/*` → frontend static
    - Configure SSL termination support with configurable cert/key paths
    - Add security headers and gzip compression
    - _Requirements: 16.7_

  - [x] 15.4 Create Docker Compose configuration
    - Define services: frontend, backend, postgres
    - Configure inter-service networking, startup dependency order (postgres → backend → frontend)
    - Add persistent volume for PostgreSQL data
    - Add health checks for each service (reporting within 30 seconds)
    - Load environment variables from .env file
    - _Requirements: 16.1, 16.9_

  - [x] 15.5 Finalize .env.example
    - Document all required environment variables with comments: DATABASE_URL, JWT_SECRET, JWT_EXPIRY, REFRESH_TOKEN_EXPIRY, MASTER_ENCRYPTION_KEY, CORS_ORIGIN, LOG_LEVEL, STORAGE_PATH, PORT, POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB
    - _Requirements: 16.8_

- [x] 16. Testing
  - [x]* 16.1 Write unit tests for auth service
    - Test registration success and failure scenarios
    - Test login with valid/invalid credentials
    - Test token refresh and rotation
    - Test password change and reset flows
    - Test rate limiting behavior
    - _Requirements: 1.1, 1.2, 2.1, 2.2, 4.1, 4.2, 5.1, 5.6_

  - [x]* 16.2 Write unit tests for file service
    - Test upload with valid/invalid files
    - Test batch upload with mixed valid/invalid files
    - Test download with ownership verification
    - Test rename validation and duplicate checking
    - Test atomic delete with rollback scenarios
    - _Requirements: 7.1, 7.3, 7.7, 9.1, 9.5, 10.1, 10.3_

  - [x]* 16.3 Write unit tests for encryption service
    - Test encryption with valid content (empty, small, boundary sizes)
    - Test decryption with corrupted key/IV/data
    - Test master key validation (missing, wrong length)
    - _Requirements: 8.1, 8.3, 8.8, 8.9_

  - [x]* 16.4 Write integration tests for API endpoints
    - Test full auth flow: register → login → refresh → logout
    - Test file lifecycle: upload → list → download → rename → delete
    - Test security headers (Helmet, CORS)
    - Test rate limiting thresholds
    - Test error responses for all endpoints
    - _Requirements: 15.1, 15.2, 15.3, 15.4, 15.6, 15.7, 15.8, 15.9, 15.10, 15.11, 15.12, 15.13_

- [x] 17. Final checkpoint - All tests pass
  - Ensure all tests pass, ask the user if questions arise.


## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at key milestones
- Property tests validate universal correctness properties defined in the design document using `fast-check`
- Unit tests validate specific examples and edge cases
- The backend uses TypeScript throughout with strict type checking
- The frontend uses TypeScript with React for type-safe component development
- All services use dependency injection for testability and the storage abstraction pattern
- File encryption and decryption happen entirely in memory — plaintext never touches disk

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "2.3"] },
    { "id": 3, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5", "3.6"] },
    { "id": 4, "tasks": ["4.1", "4.3", "4.4", "4.5"] },
    { "id": 5, "tasks": ["4.2", "4.6", "4.7", "4.8", "4.9"] },
    { "id": 6, "tasks": ["4.10", "4.11", "4.12", "4.13"] },
    { "id": 7, "tasks": ["6.1", "6.3", "6.5", "7.1", "8.1"] },
    { "id": 8, "tasks": ["6.2", "6.4", "7.2", "8.2"] },
    { "id": 9, "tasks": ["9.1"] },
    { "id": 10, "tasks": ["9.2"] },
    { "id": 11, "tasks": ["9.3", "9.4", "9.5"] },
    { "id": 12, "tasks": ["11.1", "11.2"] },
    { "id": 13, "tasks": ["11.3", "11.4", "11.5", "11.6"] },
    { "id": 14, "tasks": ["12.1"] },
    { "id": 15, "tasks": ["13.1", "13.2", "13.3"] },
    { "id": 16, "tasks": ["13.4", "13.5"] },
    { "id": 17, "tasks": ["15.1", "15.2", "15.3"] },
    { "id": 18, "tasks": ["15.4", "15.5"] },
    { "id": 19, "tasks": ["16.1", "16.2", "16.3", "16.4"] }
  ]
}
```
