# CryptoLock

Secure file encryption and storage platform. Upload files that are automatically encrypted with AES-256-GCM before being stored, and decrypt them on-the-fly when downloading. Built with a Node.js/Express backend, React frontend, PostgreSQL database, and Docker Compose for deployment.

## Features

### User Features
- **Secure file upload** — Files encrypted with per-file AES-256-GCM keys before storage (up to 50 MB, batch up to 20 files)
- **File management** — List, search, sort, rename, download, and delete encrypted files
- **In-memory decryption** — Decrypted content is never written to disk
- **User authentication** — JWT access tokens (15 min) with refresh token rotation (7 days)
- **Password management** — Change password, forgot/reset password with single-use tokens
- **User profile** — View and update profile, track storage usage
- **Dark/light theme** — Toggle between themes

### Admin Panel
- **Dashboard** — System-wide statistics (total users, files, storage usage)
- **User management** — List, search, view details, enable/disable accounts
- **File oversight** — Browse all files across users with search and filters
- **Audit logs** — Complete activity trail with filtering by user, action, date range
- **Rate-limited login** — Separate admin authentication flow with role-based access

### Security
- **Envelope encryption** — Per-file keys encrypted with a master key (AES-256-GCM)
- **bcrypt** password hashing with cost factor 12
- **Token rotation** with reuse/theft detection (revokes all sessions)
- **Rate limiting** on auth and upload endpoints
- **Helmet** security headers (HSTS, X-Frame-Options, X-Content-Type-Options)
- **CORS** policy enforcement
- **Input validation** with Zod schemas on all endpoints
- **Audit logging** for all sensitive operations
- **Request ID tracing** across logs

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, TypeScript, Vite, TailwindCSS, React Router v7 |
| Backend | Node.js 20, Express 4, TypeScript, Prisma ORM |
| Database | PostgreSQL 16 |
| Encryption | AES-256-GCM (Node.js crypto) |
| Auth | JWT (jsonwebtoken), bcrypt, refresh token rotation |
| Validation | Zod |
| File Upload | Multer |
| Logging | Winston |
| Deployment | Docker, Docker Compose, Nginx |
| Testing | Vitest, Supertest, fast-check (property-based) |

## Project Structure

```
crypto/
├── backend/
│   ├── prisma/              # Schema and migrations
│   ├── src/
│   │   ├── config/          # Environment validation, DB, constants, seed
│   │   ├── controllers/     # Request/response handlers
│   │   ├── middleware/       # Auth, admin, rate limiting, validation, upload
│   │   ├── repositories/    # Data access layer (Prisma)
│   │   ├── routes/          # Express route definitions
│   │   ├── services/        # Business logic (auth, file, encryption, admin)
│   │   ├── storage/         # Pluggable storage interface (local filesystem)
│   │   ├── utils/           # Logger, errors, filename utilities
│   │   └── validators/      # Zod schemas
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/      # Reusable UI components
│   │   ├── context/         # Auth, AdminAuth, Theme providers
│   │   ├── pages/           # Route pages (user + admin)
│   │   └── services/        # API client, auth, file, admin services
│   ├── nginx.conf
│   ├── Dockerfile
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

## Getting Started

### Prerequisites

- Docker and Docker Compose
- Node.js 20+ (for local development)
- PostgreSQL 16+ (or use the Docker service)

### Quick Start (Docker)

```bash
# 1. Clone and configure
cp .env.example .env
# Edit .env — set secure values for JWT_SECRET, MASTER_ENCRYPTION_KEY, passwords

# 2. Generate a master encryption key
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# 3. Start all services
docker compose up -d

# 4. Access the application
# Frontend: http://localhost
# Backend API: http://localhost:3000
```

### Local Development

```bash
# Backend
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run dev          # Starts on port 3000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev          # Starts on port 5173
```

## Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://cryptolock:changeme@postgres:5432/cryptolock` |
| `POSTGRES_USER` | PostgreSQL username (Docker) | `cryptolock` |
| `POSTGRES_PASSWORD` | PostgreSQL password (Docker) | `changeme` |
| `POSTGRES_DB` | PostgreSQL database name | `cryptolock` |
| `JWT_SECRET` | JWT signing secret (min 32 chars) | Random string |
| `JWT_EXPIRY` | Access token lifetime | `15m` |
| `REFRESH_TOKEN_EXPIRY` | Refresh token lifetime | `7d` |
| `MASTER_ENCRYPTION_KEY` | 64-char hex string (256-bit key) | Output of `crypto.randomBytes(32).toString('hex')` |
| `CORS_ORIGIN` | Allowed frontend origin | `http://localhost:80` |
| `LOG_LEVEL` | Logging level | `info` |
| `STORAGE_PATH` | Encrypted file storage directory | `./uploads` |
| `PORT` | Backend server port | `3000` |
| `ADMIN_EMAIL` | Super admin email (optional, for seeding) | `admin@example.com` |
| `ADMIN_PASSWORD` | Super admin password (optional) | Secure password |

## API Endpoints

### Authentication (`/api/auth`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/register` | No | Register new user |
| POST | `/login` | No | Login, returns token pair |
| POST | `/logout` | Yes | Revoke refresh token |
| POST | `/refresh` | No | Refresh access token |
| POST | `/change-password` | Yes | Change password |
| POST | `/forgot-password` | No | Request reset token |
| POST | `/reset-password` | No | Reset with token |

### Files (`/api/files`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/upload` | Yes | Upload files (multipart, max 20) |
| GET | `/` | Yes | List files (search, sort, paginate) |
| GET | `/:id` | Yes | Get file metadata |
| GET | `/:id/download` | Yes | Download decrypted file |
| PUT | `/:id` | Yes | Rename file |
| DELETE | `/:id` | Yes | Delete file |

### User (`/api/user`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/profile` | Yes | Get user profile |
| PUT | `/profile` | Yes | Update profile (name) |

### Admin (`/api/admin`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/login` | No | Admin login (rate limited) |
| POST | `/refresh` | No | Refresh admin token |
| POST | `/logout` | Admin | Admin logout |
| GET | `/statistics` | Admin | System statistics |
| GET | `/users` | Admin | List users (paginated) |
| GET | `/users/:id` | Admin | User detail |
| PATCH | `/users/:id/status` | Admin | Enable/disable user |
| GET | `/files` | Admin | Browse all files |
| GET | `/audit-logs` | Admin | Query audit logs |

## Database Schema

Six tables managed by Prisma ORM:

- **users** — User accounts with role (`user`/`super_admin`) and status (`active`/`disabled`)
- **files** — File metadata (original name, sanitized name, MIME type, size, storage path)
- **encryption_metadata** — Per-file encryption keys, IVs, auth tags (envelope-encrypted)
- **refresh_tokens** — Hashed refresh tokens with expiry and revocation tracking
- **user_sessions** — Active session tracking (user agent, IP)
- **audit_logs** — All security-relevant actions (uploads, downloads, deletes, auth events)

## Scripts

### Backend

```bash
npm run dev             # Development server with hot reload
npm run build           # Compile TypeScript
npm run start           # Run compiled JS
npm run test            # Run tests (Vitest)
npm run test:watch      # Tests in watch mode
npm run prisma:generate # Generate Prisma client
npm run prisma:migrate  # Run migrations
npm run prisma:studio   # Open Prisma Studio
```

### Frontend

```bash
npm run dev       # Vite dev server (port 5173)
npm run build     # TypeScript check + Vite build
npm run lint      # Lint with oxlint
npm run preview   # Preview production build
```

## Deployment

The application deploys as three Docker containers:

1. **postgres** — PostgreSQL 16 Alpine with health checks
2. **backend** — Multi-stage Node.js build, runs migrations on startup via `docker-entrypoint.sh`
3. **frontend** — Multi-stage Vite build served by Nginx with reverse proxy to backend

Nginx handles:
- Static file serving with long-term caching
- API request proxying to the backend
- Security headers
- Gzip compression
- SPA routing (fallback to `index.html`)
- SSL termination (configuration included, commented out by default)

## License

Private — All rights reserved.
