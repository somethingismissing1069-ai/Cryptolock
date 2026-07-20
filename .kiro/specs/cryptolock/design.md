# Design Document: CryptoLock

## Overview

CryptoLock is a secure file encryption and storage web application that enables users to upload files which are encrypted at rest using AES-256-GCM with per-file keys, protected by a master key. The system provides full lifecycle management: registration, authentication, file upload/encryption, file listing/search, and file download/decryption.

The architecture follows a three-tier pattern:
- **Frontend**: React.js SPA served via Nginx, using Vite for build, Tailwind CSS for styling, React Router for navigation
- **Backend**: Node.js/Express.js/TypeScript REST API following MVC/service-repository pattern with Prisma ORM
- **Data Layer**: PostgreSQL database for metadata/users + local encrypted file storage with interface abstraction

Key design decisions:
1. **Per-file encryption keys** — each file gets a unique AES-256 key and IV, preventing cross-file compromise
2. **Master key envelope encryption** — per-file keys are encrypted with a master key before database storage
3. **Token rotation** — refresh tokens are rotated on each use with theft detection
4. **Storage abstraction** — interface-based storage layer enables cloud migration without service changes
5. **Stream-based decryption** — files are decrypted in memory/streams, never written to disk in plaintext

## Architecture

### High-Level System Diagram

```mermaid
graph TB
    subgraph Client
        FE[React Frontend<br/>Vite + Tailwind]
    end

    subgraph Nginx
        RP[Reverse Proxy<br/>SSL Termination]
    end

    subgraph Backend["Backend (Node.js/Express/TypeScript)"]
        MW[Middleware Layer<br/>Auth, Rate Limit, Validation, CORS, Helmet]
        RC[Route Controllers]
        
        subgraph Services
            AS[Auth Service]
            FS[File Service]
            EE[Encryption Engine]
        end
        
        subgraph Repositories
            UR[User Repository]
            FR[File Repository]
            TR[Token Repository]
            AR[Audit Repository]
        end
    end

    subgraph Data
        DB[(PostgreSQL<br/>Prisma ORM)]
        SL[Storage Layer<br/>Local / S3 / Azure]
    end

    FE -->|HTTPS| RP
    RP -->|HTTP| MW
    MW --> RC
    RC --> Services
    Services --> Repositories
    Repositories --> DB
    FS --> SL
    EE --> SL
```

### Request Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant N as Nginx
    participant MW as Middleware
    participant Ctrl as Controller
    participant Svc as Service
    participant Repo as Repository
    participant DB as PostgreSQL
    participant Store as Storage

    C->>N: HTTPS Request
    N->>MW: HTTP Forward
    MW->>MW: Rate Limit Check
    MW->>MW: Auth (JWT Verify)
    MW->>MW: Schema Validation
    MW->>Ctrl: Validated Request
    Ctrl->>Svc: Business Operation
    Svc->>Repo: Data Access
    Repo->>DB: Prisma Query
    DB-->>Repo: Result
    Repo-->>Svc: Domain Object
    Svc-->>Ctrl: Response Data
    Ctrl-->>C: JSON Response
```

### File Upload & Encryption Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant FS as File Service
    participant EE as Encryption Engine
    participant SL as Storage Layer
    participant DB as Database

    C->>FS: Upload File (multipart)
    FS->>FS: Validate size, MIME, filename
    FS->>EE: Encrypt file buffer
    EE->>EE: Generate AES-256 key (CSPRNG)
    EE->>EE: Generate 128-bit IV (CSPRNG)
    EE->>EE: Encrypt content (AES-256-GCM)
    EE->>EE: Encrypt key+IV with master key
    EE-->>FS: Encrypted data + encrypted metadata
    FS->>SL: Save encrypted file
    SL-->>FS: Storage identifier (UUID)
    FS->>DB: Save file record + encryption metadata
    DB-->>FS: File ID
    FS-->>C: Success response (file ID, name, size, timestamp)
```

## Components and Interfaces

### Backend Layer Structure

```
backend/
├── src/
│   ├── config/              # Environment, database, app config
│   │   ├── env.ts           # Environment variable validation & loading
│   │   ├── database.ts      # Prisma client initialization
│   │   └── constants.ts     # App-wide constants (limits, defaults)
│   ├── controllers/         # HTTP request/response handling
│   │   ├── auth.controller.ts
│   │   ├── file.controller.ts
│   │   └── user.controller.ts
│   ├── services/            # Business logic (no HTTP awareness)
│   │   ├── auth.service.ts
│   │   ├── file.service.ts
│   │   ├── encryption.service.ts
│   │   └── audit.service.ts
│   ├── repositories/        # Data access layer (Prisma queries)
│   │   ├── user.repository.ts
│   │   ├── file.repository.ts
│   │   ├── token.repository.ts
│   │   └── audit.repository.ts
│   ├── middleware/          # Express middleware
│   │   ├── auth.middleware.ts
│   │   ├── rateLimiter.middleware.ts
│   │   ├── validation.middleware.ts
│   │   ├── errorHandler.middleware.ts
│   │   └── requestId.middleware.ts
│   ├── validators/          # Zod schemas
│   │   ├── auth.validator.ts
│   │   ├── file.validator.ts
│   │   └── user.validator.ts
│   ├── routes/              # Route definitions
│   │   ├── auth.routes.ts
│   │   ├── file.routes.ts
│   │   └── user.routes.ts
│   ├── storage/             # Storage abstraction
│   │   ├── storage.interface.ts
│   │   ├── local.storage.ts
│   │   └── index.ts
│   ├── utils/               # Shared utilities
│   │   ├── logger.ts
│   │   ├── crypto.utils.ts
│   │   └── filename.utils.ts
│   ├── types/               # TypeScript type definitions
│   │   └── index.ts
│   └── app.ts               # Express app setup
├── prisma/
│   └── schema.prisma        # Database schema
├── Dockerfile
├── tsconfig.json
└── package.json
```

### Frontend Layer Structure

```
frontend/
├── src/
│   ├── pages/               # Route-level page containers
│   │   ├── Landing.tsx
│   │   ├── Login.tsx
│   │   ├── Register.tsx
│   │   ├── Dashboard.tsx
│   │   ├── Upload.tsx
│   │   ├── FileManager.tsx
│   │   ├── Profile.tsx
│   │   ├── Settings.tsx
│   │   └── NotFound.tsx
│   ├── components/          # Reusable UI components
│   │   ├── FileCard.tsx
│   │   ├── FilePreview.tsx
│   │   ├── UploadDropZone.tsx
│   │   ├── ProgressBar.tsx
│   │   ├── Pagination.tsx
│   │   ├── SearchBar.tsx
│   │   ├── SortControl.tsx
│   │   └── ProtectedRoute.tsx
│   ├── hooks/               # Custom React hooks
│   │   ├── useAuth.ts
│   │   ├── useFiles.ts
│   │   └── useUpload.ts
│   ├── services/            # API client functions
│   │   ├── api.ts           # Axios instance with interceptors
│   │   ├── auth.service.ts
│   │   └── file.service.ts
│   ├── context/             # React context providers
│   │   └── AuthContext.tsx
│   ├── utils/               # Frontend utilities
│   │   └── format.ts
│   └── App.tsx
├── Dockerfile
├── nginx.conf
├── tailwind.config.js
├── vite.config.ts
└── package.json
```

### Key Interfaces (Low-Level Design)

#### Storage Interface

```typescript
// src/storage/storage.interface.ts

export interface StorageIdentifier {
  id: string;       // UUID v4
  path: string;     // Relative path within storage root
}

export interface IStorageProvider {
  /**
   * Save encrypted file data to storage.
   * @returns Storage identifier for retrieval/deletion
   * @throws StorageError on disk full, permission denied, or write failure
   */
  save(data: Buffer, metadata?: { originalName?: string }): Promise<StorageIdentifier>;

  /**
   * Retrieve file data by storage identifier.
   * @returns File buffer
   * @throws StorageError if file not found
   */
  retrieve(identifier: string): Promise<Buffer>;

  /**
   * Delete a file from storage.
   * @returns true if deleted, throws if not found
   * @throws StorageError if file not found or delete fails
   */
  delete(identifier: string): Promise<boolean>;

  /**
   * Check if a file exists in storage.
   */
  exists(identifier: string): Promise<boolean>;
}
```

#### Encryption Engine Interface

```typescript
// src/services/encryption.service.ts

export interface EncryptionResult {
  encryptedData: Buffer;
  encryptedKey: string;    // Base64-encoded, master-key-encrypted AES key
  encryptedIv: string;     // Base64-encoded, master-key-encrypted IV
  authTag: string;         // GCM authentication tag (Base64)
  algorithm: string;       // "aes-256-gcm"
}

export interface DecryptionInput {
  encryptedData: Buffer;
  encryptedKey: string;
  encryptedIv: string;
  authTag: string;
  algorithm: string;
}

export interface IEncryptionService {
  /**
   * Encrypt file content with a new per-file AES-256-GCM key.
   * Key and IV are encrypted with the master key before returning.
   * @throws EncryptionError if master key unavailable or encryption fails
   */
  encrypt(plaintext: Buffer): Promise<EncryptionResult>;

  /**
   * Decrypt file content using stored (master-key-encrypted) key and IV.
   * @throws DecryptionError if key/IV corrupted, data tampered, or master key unavailable
   */
  decrypt(input: DecryptionInput): Promise<Buffer>;
}
```

#### Auth Service Interface

```typescript
// src/services/auth.service.ts

export interface TokenPair {
  accessToken: string;     // JWT, 15-min expiry
  refreshToken: string;    // Opaque token, 7-day expiry
}

export interface RegisterInput {
  email: string;
  password: string;
  name: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface IAuthService {
  register(input: RegisterInput, ipAddress: string): Promise<{ userId: string }>;
  login(input: LoginInput, ipAddress: string): Promise<TokenPair>;
  logout(userId: string, ipAddress: string): Promise<void>;
  refreshToken(token: string): Promise<TokenPair>;
  changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void>;
  forgotPassword(email: string, ipAddress: string): Promise<void>;
  resetPassword(token: string, newPassword: string): Promise<void>;
}
```

#### File Service Interface

```typescript
// src/services/file.service.ts

export interface FileUploadResult {
  id: string;
  originalFilename: string;
  sanitizedFilename: string;
  size: number;
  mimeType: string;
  createdAt: Date;
}

export interface FileListQuery {
  userId: string;
  search?: string;
  sortBy?: 'name' | 'size' | 'date';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface PaginatedFileList {
  files: FileMetadata[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface IFileService {
  upload(userId: string, files: Express.Multer.File[], ipAddress: string): Promise<FileUploadResult[]>;
  getFile(userId: string, fileId: string): Promise<FileMetadata>;
  downloadFile(userId: string, fileId: string, ipAddress: string): Promise<{ buffer: Buffer; filename: string; mimeType: string }>;
  listFiles(query: FileListQuery): Promise<PaginatedFileList>;
  renameFile(userId: string, fileId: string, newFilename: string): Promise<FileMetadata>;
  deleteFile(userId: string, fileId: string, ipAddress: string): Promise<void>;
}
```

### Key Algorithms (Low-Level Design)

#### Password Validation

```typescript
// src/validators/auth.validator.ts
import { z } from 'zod';

export const passwordSchema = z.string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters')
  .refine(val => /[A-Z]/.test(val), 'Must contain at least one uppercase letter')
  .refine(val => /[a-z]/.test(val), 'Must contain at least one lowercase letter')
  .refine(val => /\d/.test(val), 'Must contain at least one digit')
  .refine(val => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(val), 
    'Must contain at least one special character');

export const emailSchema = z.string()
  .email('Invalid email format')
  .max(255, 'Email must not exceed 255 characters');

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().min(1).max(100),
});
```

#### Filename Sanitization

```typescript
// src/utils/filename.utils.ts

/**
 * Sanitize a filename by removing dangerous characters.
 * - Removes path separators (/ and \)
 * - Removes directory traversal sequences (..)
 * - Removes non-printable characters (ASCII 0-31, 127)
 * - Truncates to 255 characters
 */
export function sanitizeFilename(filename: string): string {
  let sanitized = filename
    .replace(/[\/\\]/g, '')           // Remove path separators
    .replace(/\.\./g, '')             // Remove traversal sequences
    .replace(/[\x00-\x1f\x7f]/g, '') // Remove non-printable chars
    .trim();

  if (sanitized.length > 255) {
    const ext = getExtension(sanitized);
    const nameMaxLen = 255 - ext.length;
    sanitized = sanitized.substring(0, nameMaxLen) + ext;
  }

  return sanitized || 'unnamed_file';
}

/**
 * Validate a filename for rename operations.
 * Allowed: alphanumeric, hyphens, underscores, dots, spaces.
 * Length: 1-255 characters.
 */
export function isValidFilename(filename: string): boolean {
  if (filename.length < 1 || filename.length > 255) return false;
  return /^[a-zA-Z0-9\-_. ]+$/.test(filename);
}

function getExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.substring(lastDot) : '';
}
```

#### Encryption Implementation

```typescript
// src/services/encryption.service.ts
import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const KEY_LENGTH = 32;  // 256 bits
const IV_LENGTH = 16;   // 128 bits

export class EncryptionService implements IEncryptionService {
  private masterKey: Buffer;

  constructor(masterKeyHex: string) {
    if (!masterKeyHex || masterKeyHex.length !== 64) {
      throw new Error('Master key must be a 64-character hex string (256 bits)');
    }
    this.masterKey = Buffer.from(masterKeyHex, 'hex');
  }

  async encrypt(plaintext: Buffer): Promise<EncryptionResult> {
    // Generate per-file key and IV using CSPRNG
    const fileKey = crypto.randomBytes(KEY_LENGTH);
    const iv = crypto.randomBytes(IV_LENGTH);

    // Encrypt file content with AES-256-GCM
    const cipher = crypto.createCipheriv(ALGORITHM, fileKey, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    const authTag = cipher.getAuthTag();

    // Encrypt the file key and IV with the master key (envelope encryption)
    const encryptedKey = this.encryptWithMasterKey(fileKey);
    const encryptedIv = this.encryptWithMasterKey(iv);

    return {
      encryptedData: encrypted,
      encryptedKey,
      encryptedIv,
      authTag: authTag.toString('base64'),
      algorithm: ALGORITHM,
    };
  }

  async decrypt(input: DecryptionInput): Promise<Buffer> {
    // Decrypt the file key and IV using the master key
    const fileKey = this.decryptWithMasterKey(input.encryptedKey);
    const iv = this.decryptWithMasterKey(input.encryptedIv);
    const authTag = Buffer.from(input.authTag, 'base64');

    // Decrypt file content
    const decipher = crypto.createDecipheriv(ALGORITHM, fileKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([
      decipher.update(input.encryptedData),
      decipher.final(),
    ]);

    return decrypted;
  }

  private encryptWithMasterKey(data: Buffer): string {
    const iv = crypto.randomBytes(IV_LENGTH);
    const cipher = crypto.createCipheriv(ALGORITHM, this.masterKey, iv);
    const encrypted = Buffer.concat([cipher.update(data), cipher.final()]);
    const tag = cipher.getAuthTag();
    // Format: iv:encrypted:authTag (all base64)
    return `${iv.toString('base64')}:${encrypted.toString('base64')}:${tag.toString('base64')}`;
  }

  private decryptWithMasterKey(encoded: string): Buffer {
    const [ivB64, encB64, tagB64] = encoded.split(':');
    const iv = Buffer.from(ivB64, 'base64');
    const encrypted = Buffer.from(encB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');

    const decipher = crypto.createDecipheriv(ALGORITHM, this.masterKey, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]);
  }
}
```

#### Token Rotation with Theft Detection

```typescript
// src/services/auth.service.ts (refresh logic pseudocode)

async refreshToken(token: string): Promise<TokenPair> {
  const tokenHash = hashToken(token);
  const storedToken = await this.tokenRepo.findByHash(tokenHash);

  if (!storedToken) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  if (storedToken.revokedAt) {
    // Token reuse detected — potential theft
    // Revoke ALL tokens for this user
    await this.tokenRepo.revokeAllForUser(storedToken.userId);
    throw new UnauthorizedError('Token reuse detected, all sessions revoked');
  }

  if (storedToken.expiresAt < new Date()) {
    throw new UnauthorizedError('Refresh token expired');
  }

  // Rotate: invalidate old token, issue new pair
  await this.tokenRepo.revoke(storedToken.id);

  const user = await this.userRepo.findById(storedToken.userId);
  const newAccessToken = this.generateJwt(user);
  const newRefreshToken = this.generateRefreshToken();

  await this.tokenRepo.create({
    userId: user.id,
    tokenHash: hashToken(newRefreshToken),
    expiresAt: addDays(new Date(), 7),
  });

  return { accessToken: newAccessToken, refreshToken: newRefreshToken };
}
```

#### Rate Limiting

```typescript
// src/middleware/rateLimiter.middleware.ts
import rateLimit from 'express-rate-limit';

// Auth endpoints: 10 req/min per IP
export const authRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.ip,
  handler: (req, res) => {
    res.status(429).json({
      error: 'TooManyRequests',
      message: 'Rate limit exceeded. Try again later.',
      statusCode: 429,
    });
  },
});

// File upload: 30 req/min per user
export const uploadRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.user?.id || req.ip,
  handler: (req, res) => {
    res.status(429).json({
      error: 'TooManyRequests',
      message: 'Upload rate limit exceeded.',
      statusCode: 429,
    });
  },
});
```

## Data Models

### Prisma Schema

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model User {
  id           String         @id @default(uuid()) @db.Uuid
  email        String         @unique @db.VarChar(255)
  passwordHash String         @map("password_hash") @db.VarChar(255)
  name         String         @db.VarChar(100)
  createdAt    DateTime       @default(now()) @map("created_at")
  updatedAt    DateTime       @updatedAt @map("updated_at")

  files         File[]
  refreshTokens RefreshToken[]
  sessions      UserSession[]
  auditLogs     AuditLog[]

  @@map("users")
}

model File {
  id                String             @id @default(uuid()) @db.Uuid
  userId            String             @map("user_id") @db.Uuid
  originalFilename  String             @map("original_filename") @db.VarChar(255)
  sanitizedFilename String             @map("sanitized_filename") @db.VarChar(255)
  mimeType          String             @map("mime_type") @db.VarChar(127)
  fileSize          BigInt             @map("file_size")
  storagePath       String             @map("storage_path") @db.VarChar(1024)
  createdAt         DateTime           @default(now()) @map("created_at")
  updatedAt         DateTime           @updatedAt @map("updated_at")

  user              User               @relation(fields: [userId], references: [id], onDelete: Cascade)
  encryptionMeta    EncryptionMetadata?

  @@index([userId])
  @@map("files")
}

model EncryptionMetadata {
  id            String   @id @default(uuid()) @db.Uuid
  fileId        String   @unique @map("file_id") @db.Uuid
  encryptionKey String   @map("encryption_key")
  iv            String
  authTag       String   @map("auth_tag")
  algorithm     String   @db.VarChar(50)
  createdAt     DateTime @default(now()) @map("created_at")

  file File @relation(fields: [fileId], references: [id], onDelete: Cascade)

  @@index([fileId])
  @@map("encryption_metadata")
}

model RefreshToken {
  id        String    @id @default(uuid()) @db.Uuid
  userId    String    @map("user_id") @db.Uuid
  tokenHash String    @unique @map("token_hash") @db.VarChar(255)
  expiresAt DateTime  @map("expires_at")
  createdAt DateTime  @default(now()) @map("created_at")
  revokedAt DateTime? @map("revoked_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([tokenHash])
  @@index([userId])
  @@map("refresh_tokens")
}

model UserSession {
  id        String   @id @default(uuid()) @db.Uuid
  userId    String   @map("user_id") @db.Uuid
  tokenHash String   @unique @map("token_hash") @db.VarChar(255)
  userAgent String   @map("user_agent") @db.VarChar(512)
  ipAddress String   @map("ip_address") @db.VarChar(45)
  createdAt DateTime @default(now()) @map("created_at")
  expiresAt DateTime @map("expires_at")

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([tokenHash])
  @@index([userId])
  @@map("user_sessions")
}

model AuditLog {
  id           String   @id @default(uuid()) @db.Uuid
  userId       String?  @map("user_id") @db.Uuid
  action       String   @db.VarChar(100)
  resourceType String   @map("resource_type") @db.VarChar(100)
  resourceId   String   @map("resource_id") @db.VarChar(255)
  ipAddress    String   @map("ip_address") @db.VarChar(45)
  timestamp    DateTime @default(now())

  user User? @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("audit_logs")
}
```

### Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ File : "owns"
    User ||--o{ RefreshToken : "has"
    User ||--o{ UserSession : "has"
    User ||--o{ AuditLog : "generates"
    File ||--|| EncryptionMetadata : "has"

    User {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar name
        timestamp created_at
        timestamp updated_at
    }

    File {
        uuid id PK
        uuid user_id FK
        varchar original_filename
        varchar sanitized_filename
        varchar mime_type
        bigint file_size
        varchar storage_path
        timestamp created_at
        timestamp updated_at
    }

    EncryptionMetadata {
        uuid id PK
        uuid file_id FK_UK
        text encryption_key
        text iv
        text auth_tag
        varchar algorithm
        timestamp created_at
    }

    RefreshToken {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        timestamp expires_at
        timestamp created_at
        timestamp revoked_at
    }

    UserSession {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        varchar user_agent
        varchar ip_address
        timestamp created_at
        timestamp expires_at
    }

    AuditLog {
        uuid id PK
        uuid user_id FK
        varchar action
        varchar resource_type
        varchar resource_id
        varchar ip_address
        timestamp timestamp
    }
```


## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Encryption Round-Trip

*For any* valid file content (Buffer of 0 to 50MB), encrypting the content and then decrypting it with the stored key, IV, and auth tag SHALL produce output identical to the original content byte-for-byte.

**Validates: Requirements 8.3, 9.4**

### Property 2: Unique Encryption Parameters Per File

*For any* set of N files encrypted by the Encryption Engine, each file SHALL receive a distinct AES-256 key (32 bytes) and a distinct 128-bit IV (16 bytes), and no two files SHALL share the same key or the same IV.

**Validates: Requirements 8.1, 8.2**

### Property 3: Encrypted Data Differs From Plaintext

*For any* non-empty file content, the encrypted output stored in the Storage Layer SHALL NOT be equal to the original plaintext content, and the stored encryption key and IV SHALL NOT be the raw key/IV bytes (they must be envelope-encrypted with the master key).

**Validates: Requirements 8.4, 8.6**

### Property 4: Storage Round-Trip

*For any* valid Buffer (0 bytes to 50MB), calling `save(data)` on the Storage Layer and then `retrieve(identifier)` with the returned identifier SHALL produce output identical to the original data. Additionally, after `delete(identifier)`, calling `exists(identifier)` SHALL return false.

**Validates: Requirements 13.1**

### Property 5: Password Validation Identifies Rule Violations

*For any* string that violates one or more password policy rules (fewer than 8 characters, more than 128 characters, missing uppercase, missing lowercase, missing digit, or missing special character), the password validator SHALL reject the string and return an error message identifying each specific rule that was violated.

**Validates: Requirements 1.4, 5.3**

### Property 6: Email Validation Rejects Invalid Formats

*For any* string that does not conform to a valid email format (missing @, missing domain, invalid characters, exceeds 255 characters), the email validator SHALL reject the string and return a validation error.

**Validates: Requirements 1.3, 2.3**

### Property 7: Filename Sanitization Removes Dangerous Content

*For any* arbitrary string used as a filename, the `sanitizeFilename` function SHALL produce output that: (a) contains no path separator characters (/ or \), (b) contains no directory traversal sequences (..), (c) contains no non-printable characters (ASCII 0-31, 127), (d) has a length of at most 255 characters, and (e) is non-empty (defaulting to 'unnamed_file' if the sanitized result would be empty).

**Validates: Requirements 7.9**

### Property 8: Filename Validation Enforces Naming Rules

*For any* string containing only alphanumeric characters, hyphens, underscores, dots, and spaces with length between 1 and 255, the `isValidFilename` function SHALL return true. *For any* string containing characters outside this set, or with length 0 or exceeding 255, the function SHALL return false.

**Validates: Requirements 10.1, 10.2**

### Property 9: File Access Enforces Ownership

*For any* file and any user who is not the file's owner, all file operations (download, rename, delete, get metadata) SHALL return a 403 Forbidden response. *For any* file and its owner, those operations SHALL succeed (given valid input).

**Validates: Requirements 9.1, 9.2, 10.5, 10.9**

### Property 10: Token Rotation Invalidates Previous Token

*For any* valid refresh token that is used to obtain a new token pair, the previous refresh token SHALL become invalid and any subsequent attempt to use it SHALL be rejected with a 401 response.

**Validates: Requirements 4.4**

### Property 11: Token Reuse Detection Revokes All Sessions

*For any* refresh token that has been rotated (invalidated), if that token is presented again for refresh, the system SHALL revoke ALL refresh tokens belonging to the associated user, rendering all their sessions invalid.

**Validates: Requirements 4.5**

### Property 12: Invalid Tokens Are Rejected

*For any* string that is not a valid, non-expired, non-revoked token (JWT for auth, refresh token for refresh, reset token for password reset), the corresponding endpoint SHALL return a 401 or 400 error without modifying any system state.

**Validates: Requirements 3.4, 4.3, 5.7**

### Property 13: Security-Sensitive Responses Are Indistinguishable

*For any* login attempt with invalid credentials (whether the email doesn't exist or the password is wrong), the response body, status code, and response timing SHALL be indistinguishable. Similarly, *for any* forgot-password request (whether the email is registered or not), the response SHALL be identical in structure.

**Validates: Requirements 2.2, 5.5**

### Property 14: Sensitive Data Never Exposed in Outputs

*For any* API response or log entry produced by the system, the output SHALL NOT contain: password hashes, raw encryption keys, initialization vectors, refresh token values, JWT secrets, master key values, or file content. Profile responses SHALL exclude password_hash, encryption keys, token hashes, and internal IDs of related records.

**Validates: Requirements 6.2, 17.1, 17.4, 17.5**

### Property 15: Search Filters by Case-Insensitive Substring

*For any* list of files owned by a user and any search query string of at least 1 character, the search results SHALL contain exactly those files whose filenames contain the query as a case-insensitive substring, and no others.

**Validates: Requirements 10.6**

### Property 16: Sort Orders Results Correctly

*For any* list of files and any sort configuration (field: name|size|date, direction: asc|desc), the returned list SHALL be ordered according to the specified field and direction. When no sort is specified, results SHALL be ordered by date descending.

**Validates: Requirements 10.7**

### Property 17: Pagination Returns Correct Subsets

*For any* total file count N and any valid page size P (1-100) and page number, the response SHALL contain at most P items, the total count SHALL equal N, totalPages SHALL equal ceil(N/P), and the union of all pages SHALL equal the complete file set with no duplicates or omissions.

**Validates: Requirements 10.8**

### Property 18: MIME Type Validation Against Allowlist

*For any* file with a MIME type present in the configured allowlist, the upload SHALL be accepted. *For any* file with a MIME type NOT in the allowlist, the upload SHALL be rejected with an appropriate error.

**Validates: Requirements 7.6**

### Property 19: Request Validation Rejects Malformed Input

*For any* request body that does not conform to the defined Zod schema for the target endpoint, the API SHALL return a 400 Bad Request with details indicating which fields failed validation. *For any* request with a Content-Type header that doesn't match expected values, the API SHALL reject the request.

**Validates: Requirements 11.7, 11.8, 11.9**

### Property 20: XSS Sanitization Encodes HTML Entities

*For any* user-supplied string containing HTML-significant characters (<, >, &, ", '), the output encoding function SHALL replace them with their HTML entity equivalents, ensuring no raw HTML can be injected into responses.

**Validates: Requirements 11.10**

## Error Handling

### Error Response Format

All errors return a consistent JSON structure:

```json
{
  "error": "ErrorType",
  "message": "Human-readable description",
  "statusCode": 400
}
```

### Error Handling Strategy

| Layer | Responsibility | Approach |
|-------|---------------|----------|
| Controller | Catch service errors, map to HTTP status | Try-catch wrapper, error classification |
| Service | Throw typed errors for business rule violations | Custom error classes (ValidationError, AuthError, NotFoundError, ForbiddenError) |
| Repository | Wrap Prisma errors into domain errors | Catch PrismaClientKnownRequestError, map to appropriate domain error |
| Middleware | Global catch-all for unhandled errors | Express error handler middleware |
| Encryption | Catch crypto failures, prevent key leakage | Never include key/IV/algorithm in error messages |
| Storage | Catch I/O errors, report without partial state | Atomic write/delete with rollback |

### Custom Error Classes

```typescript
// src/utils/errors.ts

export abstract class AppError extends Error {
  abstract statusCode: number;
  abstract errorType: string;

  toResponse() {
    return {
      error: this.errorType,
      message: this.message,
      statusCode: this.statusCode,
    };
  }
}

export class ValidationError extends AppError {
  statusCode = 400;
  errorType = 'ValidationError';
  constructor(message: string, public fields?: Record<string, string>) {
    super(message);
  }
}

export class AuthenticationError extends AppError {
  statusCode = 401;
  errorType = 'AuthenticationError';
}

export class ForbiddenError extends AppError {
  statusCode = 403;
  errorType = 'ForbiddenError';
}

export class NotFoundError extends AppError {
  statusCode = 404;
  errorType = 'NotFoundError';
}

export class RateLimitError extends AppError {
  statusCode = 429;
  errorType = 'TooManyRequests';
}

export class ServiceUnavailableError extends AppError {
  statusCode = 503;
  errorType = 'ServiceUnavailable';
}
```

### Global Error Handler

```typescript
// src/middleware/errorHandler.middleware.ts

export function globalErrorHandler(
  err: Error, req: Request, res: Response, next: NextFunction
): void {
  const requestId = req.headers['x-request-id'] || generateRequestId();

  if (err instanceof AppError) {
    logger.warn({
      type: err.errorType,
      message: err.message,
      requestId,
      method: req.method,
      path: req.path,
      userId: req.user?.id,
    });

    res.status(err.statusCode).json({
      ...err.toResponse(),
      requestId,
    });
    return;
  }

  // Unhandled error — log full details, return generic response
  logger.error({
    type: 'UnhandledError',
    message: err.message,
    stack: err.stack,
    requestId,
    method: req.method,
    path: req.path,
    userId: req.user?.id,
  });

  res.status(500).json({
    error: 'InternalServerError',
    message: 'An unexpected error occurred',
    statusCode: 500,
    requestId,
  });
}
```

### Encryption Error Handling

```typescript
// Encryption errors never expose crypto parameters
try {
  const result = await encryptionService.encrypt(fileBuffer);
} catch (error) {
  logger.error({
    type: 'EncryptionError',
    message: 'File encryption failed',
    fileId: file.id,
    userId: userId,
    // NEVER log: key, iv, algorithm params, plaintext
  });
  throw new ServiceUnavailableError('File processing failed');
}
```

### Atomic Delete Operation

```typescript
// src/services/file.service.ts — atomic delete with rollback
async deleteFile(userId: string, fileId: string, ipAddress: string): Promise<void> {
  const file = await this.fileRepo.findByIdAndUser(fileId, userId);
  if (!file) throw new ForbiddenError('Access denied');

  // Use transaction for atomicity
  try {
    await this.prisma.$transaction(async (tx) => {
      // Remove encryption metadata
      await tx.encryptionMetadata.delete({ where: { fileId } });
      // Remove file record
      await tx.file.delete({ where: { id: fileId } });
    });

    // Remove from storage (after DB success)
    await this.storage.delete(file.storagePath);
  } catch (error) {
    // If storage delete fails after DB commit, log for manual cleanup
    logger.error({ type: 'OrphanedStorageFile', storagePath: file.storagePath });
    throw new ServiceUnavailableError('File deletion failed');
  }

  await this.auditService.log({
    userId, action: 'file.delete', resourceType: 'file',
    resourceId: fileId, ipAddress,
  });
}
```

## Testing Strategy

### Testing Approach

The testing strategy uses a dual approach:

1. **Property-Based Tests** (via [fast-check](https://github.com/dubzzz/fast-check)) — verify universal correctness properties across randomized inputs. Minimum 100 iterations per property.
2. **Unit Tests** (via Jest/Vitest) — verify specific examples, edge cases, and integration points.
3. **Integration Tests** — verify API endpoints, database operations, and middleware behavior end-to-end.

### Property-Based Testing Configuration

- **Library**: `fast-check` (TypeScript-native, integrates with Jest/Vitest)
- **Iterations**: Minimum 100 per property test (configurable via `numRuns`)
- **Tag Format**: `// Feature: cryptolock, Property {N}: {description}`

### Test Organization

```
backend/
├── tests/
│   ├── unit/
│   │   ├── services/
│   │   │   ├── encryption.service.test.ts
│   │   │   ├── auth.service.test.ts
│   │   │   └── file.service.test.ts
│   │   ├── validators/
│   │   │   ├── password.validator.test.ts
│   │   │   ├── email.validator.test.ts
│   │   │   └── filename.validator.test.ts
│   │   └── utils/
│   │       ├── filename.utils.test.ts
│   │       └── sanitize.utils.test.ts
│   ├── property/
│   │   ├── encryption.property.test.ts    # Properties 1, 2, 3
│   │   ├── storage.property.test.ts       # Property 4
│   │   ├── validation.property.test.ts    # Properties 5, 6, 7, 8, 18, 19, 20
│   │   ├── auth.property.test.ts          # Properties 10, 11, 12, 13
│   │   ├── access.property.test.ts        # Property 9
│   │   ├── search.property.test.ts        # Properties 15, 16, 17
│   │   └── security.property.test.ts      # Property 14
│   └── integration/
│       ├── auth.integration.test.ts
│       ├── files.integration.test.ts
│       └── middleware.integration.test.ts
frontend/
├── tests/
│   ├── components/
│   ├── pages/
│   └── hooks/
```

### Property Test Implementation Pattern

Each property test follows this structure:

```typescript
import * as fc from 'fast-check';
import { describe, it, expect } from 'vitest';

describe('Encryption Service Properties', () => {
  // Feature: cryptolock, Property 1: Encryption Round-Trip
  it('encrypting then decrypting returns original content', () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ minLength: 0, maxLength: 1024 * 1024 }),  // Up to 1MB for test speed
        async (content) => {
          const buffer = Buffer.from(content);
          const encrypted = await encryptionService.encrypt(buffer);
          const decrypted = await encryptionService.decrypt({
            encryptedData: encrypted.encryptedData,
            encryptedKey: encrypted.encryptedKey,
            encryptedIv: encrypted.encryptedIv,
            authTag: encrypted.authTag,
            algorithm: encrypted.algorithm,
          });
          expect(decrypted).toEqual(buffer);
        }
      ),
      { numRuns: 100 }
    );
  });
});
```

### Unit Test Focus Areas

- **Specific examples**: Login with known credentials, upload with specific file types
- **Edge cases**: Empty password, 50MB boundary, 255-char filenames, Unicode names
- **Error conditions**: DB unavailable, storage full, corrupted encryption data
- **Integration points**: Middleware chain, controller-service wiring, Prisma query results
- **Rate limiting thresholds**: Exactly at limit and one over

### Integration Test Focus Areas

- **API contract**: Request/response format for all 14 REST endpoints
- **Auth flow**: Full registration → login → refresh → logout cycle
- **File lifecycle**: Upload → list → download → rename → delete
- **Error propagation**: Service unavailable, partial failures, rollbacks
- **Security headers**: Helmet, CORS, rate limiting behavior

### Frontend Testing

- **Component tests** (React Testing Library): Render, interaction, accessibility
- **E2E tests** (Playwright/Cypress): Full user flows (register, upload, download)
- **Visual regression**: Responsive layout at 320px, 768px, 1024px, 2560px
