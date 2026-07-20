# Requirements Document

## Introduction

CryptoLock is a production-ready web application that provides secure file encryption and storage. Users can upload files, which are encrypted with AES-256 before storage, and later decrypt and download those files after authentication. The system uses a React.js frontend, a Node.js/Express/TypeScript backend, PostgreSQL for metadata and user management, and local encrypted storage with a path to cloud migration. The architecture follows MVC patterns with clean separation of concerns, containerized deployment via Docker, and comprehensive security hardening.

## Glossary

- **CryptoLock_System**: The complete web application including frontend, backend, database, and storage components
- **Auth_Service**: The backend authentication module responsible for user registration, login, logout, token management, and password operations
- **Encryption_Engine**: The backend module responsible for AES-256 key generation, IV generation, file encryption, and file decryption
- **File_Service**: The backend module responsible for file upload handling, metadata management, storage coordination, and file retrieval
- **Storage_Layer**: The local file system storage component that persists encrypted files and supports future migration to cloud providers (AWS S3, Azure Blob)
- **API_Gateway**: The Express.js REST API layer that routes requests, applies middleware, and enforces security policies
- **Frontend_App**: The React.js single-page application providing the user interface
- **Database**: The PostgreSQL database managed via Prisma ORM storing users, files, encryption metadata, refresh tokens, audit logs, and sessions
- **User**: A registered individual who interacts with CryptoLock to upload, encrypt, store, and retrieve files
- **JWT_Token**: A JSON Web Token used for stateless authentication, issued on login and refreshed via refresh tokens
- **Refresh_Token**: A long-lived token stored in the database used to issue new JWT access tokens without re-authentication
- **AES-256**: Advanced Encryption Standard with 256-bit key length used for symmetric file encryption
- **IV**: Initialization Vector — a random value generated per file encryption to ensure identical files produce different ciphertexts
- **Encryption_Key**: A unique AES-256 symmetric key generated for each file encryption operation
- **Audit_Log**: A database record capturing security-relevant actions such as login attempts, file access, and configuration changes

## Requirements

### Requirement 1: User Registration

**User Story:** As a new user, I want to register an account with CryptoLock, so that I can securely store and manage encrypted files.

#### Acceptance Criteria

1. WHEN a registration request is received with a valid email and a password that meets all validation rules, THE Auth_Service SHALL create a new user record with the password hashed using bcrypt with a cost factor of at least 12
2. WHEN a registration request is received with an email that already exists in the Database, THE Auth_Service SHALL return an error indicating that the email address is already registered, without revealing additional account details
3. WHEN a registration request is received with an invalid email format, THE Auth_Service SHALL return a validation error indicating the email field is malformed
4. WHEN a registration request is received with a password shorter than 8 characters or longer than 128 characters, or missing at least one uppercase letter, one lowercase letter, one digit, or one special character, THE Auth_Service SHALL return a validation error indicating which password rules were not satisfied
5. THE Auth_Service SHALL validate all registration input fields using a schema validation library (Zod or Joi) before processing
6. WHEN a user is successfully registered, THE Auth_Service SHALL record the registration event in the Audit_Log including the user identifier, a timestamp, and the event type
7. IF the Database is unavailable during a registration request, THEN THE Auth_Service SHALL return an error indicating a temporary service failure and SHALL NOT create a partial user record

### Requirement 2: User Login

**User Story:** As a registered user, I want to log in to CryptoLock, so that I can access my encrypted files.

#### Acceptance Criteria

1. WHEN a login request is received with a valid email and matching password, THE Auth_Service SHALL return a JWT_Token with an expiration time of 15 minutes and a Refresh_Token with an expiration time of 7 days
2. WHEN a login request is received with an incorrect password or a non-existent email, THE Auth_Service SHALL return a 401 Unauthorized error with an identical response body and comparable response time regardless of which credential was invalid
3. WHEN a login request is received with an invalid email format or an empty password field, THE Auth_Service SHALL return a 400 Bad Request error with validation details
4. WHEN a successful login occurs, THE Auth_Service SHALL store the Refresh_Token as a hash in the Database with the associated user ID and expiration timestamp
5. WHEN a successful login occurs, THE Auth_Service SHALL record the login event in the Audit_Log
6. WHEN a failed login occurs, THE Auth_Service SHALL record the failed attempt in the Audit_Log including the attempted email address and the requesting IP address

### Requirement 3: User Logout

**User Story:** As a logged-in user, I want to log out of CryptoLock, so that my session is terminated and tokens are invalidated.

#### Acceptance Criteria

1. WHEN a logout request is received with a valid JWT_Token, THE Auth_Service SHALL revoke the associated Refresh_Token in the Database within 2 seconds of receiving the request
2. WHEN a logout request is received with a valid JWT_Token, THE Auth_Service SHALL return a 200 OK status confirming the logout
3. WHEN a logout event occurs, THE Auth_Service SHALL record the logout event in the Audit_Log including the user identifier, timestamp, and source IP address
4. IF a logout request is received with an invalid, expired, or missing JWT_Token, THEN THE Auth_Service SHALL return a 401 Unauthorized status and SHALL NOT modify any Refresh_Token in the Database
5. IF a logout request is received with a valid JWT_Token but the associated Refresh_Token is already revoked, THEN THE Auth_Service SHALL return a 200 OK status without error

### Requirement 4: JWT Token Refresh

**User Story:** As a logged-in user, I want my session to remain active without re-entering credentials, so that I have a seamless experience.

#### Acceptance Criteria

1. WHEN a refresh request is received with a valid and non-expired Refresh_Token, THE Auth_Service SHALL issue a new JWT_Token with a 15-minute expiration and a new Refresh_Token with a 7-day expiration
2. WHEN a refresh request is received with an expired Refresh_Token, THE Auth_Service SHALL return a 401 Unauthorized error
3. WHEN a refresh request is received with an invalid or revoked Refresh_Token, THE Auth_Service SHALL return a 401 Unauthorized error
4. WHEN a new Refresh_Token is issued, THE Auth_Service SHALL invalidate the previous Refresh_Token (token rotation)
5. IF a previously invalidated Refresh_Token is presented for refresh (indicating potential token theft), THEN THE Auth_Service SHALL revoke all Refresh_Tokens belonging to the affected user

### Requirement 5: Password Management

**User Story:** As a user, I want to change my password, reset a forgotten password, and receive a reset link, so that I can maintain access to my account.

#### Acceptance Criteria

1. WHEN a change-password request is received with a valid current password and a new password that meets the password policy, THE Auth_Service SHALL update the password hash in the Database and return a success response
2. IF a change-password request is received with an incorrect current password, THEN THE Auth_Service SHALL return a 401 Unauthorized error without indicating whether the account exists
3. IF a change-password or reset-password request is received with a new password that does not meet the password policy (minimum 8 characters, at least one uppercase letter, one lowercase letter, one digit, and one special character), THEN THE Auth_Service SHALL return an error response indicating which policy rules were not satisfied
4. WHEN a forgot-password request is received with a registered email, THE Auth_Service SHALL generate a single-use reset token that expires after 15 minutes and send a reset link containing the token to the email
5. IF a forgot-password request is received with an unregistered email, THEN THE Auth_Service SHALL return a 200 OK response identical in structure and timing to the registered-email response without revealing whether the email exists
6. WHEN a reset-password request is received with a valid, non-expired, and unused reset token and a new password that meets the password policy, THE Auth_Service SHALL update the password hash and invalidate the reset token
7. IF a reset-password request is received with an expired, invalid, or previously used reset token, THEN THE Auth_Service SHALL return a 400 Bad Request error
8. IF more than 5 failed change-password attempts occur for the same account within a 15-minute window, THEN THE Auth_Service SHALL reject subsequent change-password requests for that account for 15 minutes and return a 429 Too Many Requests error
9. WHEN a password change or reset occurs, THE Auth_Service SHALL record an entry in the Audit_Log containing the user identifier, the operation type (change or reset), a timestamp, and a success or failure indicator
10. IF more than 5 forgot-password requests are received for the same email address within a 60-minute window, THEN THE Auth_Service SHALL suppress further reset token generation for that email for 60 minutes while still returning a 200 OK response

### Requirement 6: User Profile

**User Story:** As a user, I want to view and manage my profile information, so that I can keep my account details current.

#### Acceptance Criteria

1. WHEN a GET request is received at /api/user/profile with a valid JWT_Token, THE API_Gateway SHALL return the authenticated user's profile data including email, name, created date, and storage usage (sum of original file sizes in bytes)
2. THE API_Gateway SHALL exclude the following fields from the profile response: password_hash, encryption keys, refresh token hashes, and internal database identifiers for related records
3. IF a GET request is received at /api/user/profile with an invalid or expired JWT_Token, THEN THE API_Gateway SHALL return a 401 Unauthorized error
4. WHEN a profile update request is received with valid fields (name), THE Auth_Service SHALL update the specified fields in the Database and return the updated profile
5. WHEN a profile update occurs, THE Auth_Service SHALL record the event in the Audit_Log including the user identifier, changed fields, and timestamp

### Requirement 7: File Upload

**User Story:** As an authenticated user, I want to upload files to CryptoLock, so that they are encrypted and stored securely.

#### Acceptance Criteria

1. WHEN a file upload request is received with a valid JWT_Token, THE File_Service SHALL accept the file for processing and return a success response containing the file identifier, stored filename, file size in bytes, and upload timestamp
2. WHEN multiple files are uploaded in a single request (maximum 20 files per request), THE File_Service SHALL process each file individually for encryption and storage, and return individual success or failure status for each file in the response
3. IF one or more files in a batch upload fail validation, THEN THE File_Service SHALL reject only the invalid files, process the valid files, and return a response indicating the success or failure status of each file
4. WHEN a folder upload is received, THE File_Service SHALL preserve the relative folder path in metadata and process each file individually, subject to the same per-file and per-batch limits
5. WHEN a file upload is received, THE File_Service SHALL validate the file size does not exceed 50 MB before processing
6. WHEN a file upload is received, THE File_Service SHALL validate the file MIME type against the configured allowlist before processing
7. IF a file exceeds 50 MB, THEN THE File_Service SHALL reject the file with an error response indicating the file exceeds the maximum allowed size
8. IF a file has a MIME type not present in the configured allowlist, THEN THE File_Service SHALL reject the file with an error response indicating the file type is not permitted
9. WHEN storing file metadata, THE File_Service SHALL sanitize the original filename by removing path separator characters, directory traversal sequences, and non-printable characters, and truncate the filename to a maximum of 255 characters
10. WHEN a file upload is successfully processed, THE File_Service SHALL record an entry in the Audit_Log containing the user identifier, file identifier, original filename, file size, and timestamp of the upload
11. IF the storage backend is unavailable during file upload, THEN THE File_Service SHALL return an error response indicating the service is temporarily unavailable and SHALL NOT record a partial or corrupt file entry

### Requirement 8: File Encryption

**User Story:** As a user uploading a file, I want each file to be independently encrypted with a unique key, so that compromise of one file does not affect others.

#### Acceptance Criteria

1. WHEN a file is accepted for processing, THE Encryption_Engine SHALL generate a unique AES-256 Encryption_Key for the file using a cryptographically secure pseudorandom number generator (CSPRNG)
2. WHEN a file is accepted for processing, THE Encryption_Engine SHALL generate a 128-bit random IV for the file using a cryptographically secure pseudorandom number generator (CSPRNG)
3. WHEN a file is accepted for processing, THE Encryption_Engine SHALL encrypt the file content using AES-256-GCM with the generated Encryption_Key and IV
4. THE Encryption_Engine SHALL store only the encrypted version of the file in the Storage_Layer
5. THE Encryption_Engine SHALL never write plaintext file content to the Storage_Layer or any temporary directory accessible outside the process
6. THE Encryption_Engine SHALL encrypt the Encryption_Key and IV using a master key loaded from environment variables before storing them as encryption metadata in the Database, associated with the file record
7. WHEN encryption is complete, THE File_Service SHALL save a file metadata record in the Database containing the original filename, file size, MIME type, upload timestamp, owner user ID, and storage path
8. IF encryption of the file content fails, THEN THE Encryption_Engine SHALL discard any partially written data, ensure no plaintext content persists in the Storage_Layer or temporary directories, and return an error indication to the caller
9. IF the master key is unavailable from environment variables at the time of encryption, THEN THE Encryption_Engine SHALL reject the file processing request and return an error indication to the caller without writing any data to the Storage_Layer

### Requirement 9: File Download and Decryption

**User Story:** As an authenticated user, I want to download my encrypted files in their original form, so that I can access my data when needed.

#### Acceptance Criteria

1. WHEN a download request is received for a specific file ID with a valid JWT_Token, THE File_Service SHALL verify that the requesting user owns the file
2. IF the requesting user does not own the file, THEN THE File_Service SHALL return a 403 Forbidden error without revealing whether the file exists
3. IF the requested file ID does not exist in the Database, THEN THE File_Service SHALL return a 404 Not Found error
4. WHEN file ownership is verified, THE Encryption_Engine SHALL retrieve the Encryption_Key and IV from the Database and decrypt the file in memory using AES-256-GCM
5. IF decryption fails due to a corrupted key, corrupted file data, or missing IV, THEN THE File_Service SHALL return an error indicating the file cannot be retrieved and SHALL record the failure in the Audit_Log
6. WHEN decryption succeeds, THE File_Service SHALL stream the decrypted file content to the user with the Content-Type header set to the file's original MIME type and the Content-Disposition header set to attachment with the original filename
7. THE File_Service SHALL never persist the decrypted file content to disk during the download operation
8. WHEN a file download completes successfully, THE File_Service SHALL record the download event in the Audit_Log including the user ID, file ID, timestamp, and file size

### Requirement 10: File Management Operations

**User Story:** As a user, I want to rename, delete, search, sort, and paginate my files, so that I can organize and find files efficiently.

#### Acceptance Criteria

1. WHEN a rename request is received for a file the user owns, THE File_Service SHALL validate that the new filename is between 1 and 255 characters, contains only allowed characters (alphanumeric, hyphens, underscores, dots, and spaces), and update the filename in the Database metadata
2. IF a rename request provides a filename that fails validation or is a duplicate of an existing filename owned by the same user in the same directory, THEN THE File_Service SHALL reject the request with an error indicating the reason for rejection
3. WHEN a delete request is received for a file the user owns, THE File_Service SHALL remove the encrypted file from the Storage_Layer, remove the metadata from the Database, and remove the encryption metadata from the Database as an atomic operation, ensuring all removals succeed or none are applied
4. IF a delete operation fails partway through (Storage_Layer or Database removal fails), THEN THE File_Service SHALL roll back any completed steps and return an error indicating the deletion failed
5. WHEN a list-files request is received with a valid JWT_Token, THE File_Service SHALL return only files belonging to the authenticated user
6. WHEN a list-files request includes a search query parameter of at least 1 character, THE File_Service SHALL filter results by case-insensitive substring matching of the query against filenames
7. WHEN a list-files request includes sort parameters, THE File_Service SHALL order results by the specified field (name, size, date) and direction (ascending, descending), defaulting to date descending when no sort parameters are provided
8. WHEN a list-files request is received, THE File_Service SHALL paginate results with a configurable page size between 1 and 100 items (default: 20 items per page) and return pagination metadata (total count, current page, total pages)
9. IF a file operation is requested for a file the user does not own, THEN THE File_Service SHALL return a 403 Forbidden error
10. WHEN a file deletion occurs, THE File_Service SHALL record the deletion event in the Audit_Log including the file identifier, the user who performed the deletion, and a timestamp

### Requirement 11: Security Middleware and Headers

**User Story:** As the system operator, I want comprehensive security protections applied to all requests, so that the application is hardened against common web attacks.

#### Acceptance Criteria

1. THE API_Gateway SHALL apply Helmet middleware to set secure HTTP headers on all responses including X-Content-Type-Options: nosniff, X-Frame-Options: DENY, and Strict-Transport-Security with a max-age of at least 31536000 seconds
2. THE API_Gateway SHALL configure CORS to allow requests only from the configured frontend origin, permitting only GET, POST, PUT, and DELETE methods, and allowing only Authorization, Content-Type, and X-Requested-With headers
3. THE API_Gateway SHALL apply rate limiting to authentication endpoints (maximum 10 requests per minute per IP for login and registration)
4. IF a client exceeds the rate limit on authentication endpoints, THEN THE API_Gateway SHALL return a 429 Too Many Requests error with a Retry-After header indicating the number of seconds until the limit resets
5. THE API_Gateway SHALL apply rate limiting to file upload endpoints (maximum 30 requests per minute per user)
6. IF a client exceeds the rate limit on file upload endpoints, THEN THE API_Gateway SHALL return a 429 Too Many Requests error
7. THE API_Gateway SHALL validate all request bodies against defined schemas using Zod or Joi before reaching controller logic
8. IF schema validation fails, THEN THE API_Gateway SHALL return a 400 Bad Request error with details indicating which fields failed validation
9. THE API_Gateway SHALL reject requests with Content-Type headers that do not match expected values (application/json for API endpoints, multipart/form-data for file upload)
10. THE API_Gateway SHALL sanitize all user-supplied string inputs to prevent XSS injection by encoding HTML entities in output

### Requirement 12: Database Schema and Migrations

**User Story:** As a developer, I want a normalized database schema managed by Prisma ORM, so that data integrity is maintained and migrations are version-controlled.

#### Acceptance Criteria

1. THE Database SHALL store User records with fields: id (UUID, primary key), email (string, unique, max 255 characters), password_hash (string, max 255 characters), name (string, max 100 characters), created_at (timestamp), updated_at (timestamp)
2. THE Database SHALL store File records with fields: id (UUID, primary key), user_id (UUID, foreign key to User), original_filename (string, max 255 characters), sanitized_filename (string, max 255 characters), mime_type (string, max 127 characters), file_size (bigint, minimum 0), storage_path (string, max 1024 characters), created_at (timestamp), updated_at (timestamp)
3. THE Database SHALL store Encryption_Metadata records with fields: id (UUID, primary key), file_id (UUID, foreign key to File, unique), encryption_key (string, encrypted at rest), iv (string), algorithm (string, max 50 characters), created_at (timestamp)
4. THE Database SHALL store Refresh_Token records with fields: id (UUID, primary key), user_id (UUID, foreign key to User), token_hash (string, unique, max 255 characters), expires_at (timestamp), created_at (timestamp), revoked_at (timestamp, nullable)
5. THE Database SHALL store Audit_Log records with fields: id (UUID, primary key), user_id (UUID, foreign key to User, nullable), action (string, max 100 characters), resource_type (string, max 100 characters), resource_id (string, max 255 characters), ip_address (string, max 45 characters), timestamp (timestamp)
6. THE Database SHALL store User_Session records with fields: id (UUID, primary key), user_id (UUID, foreign key to User), token_hash (string, unique, max 255 characters), user_agent (string, max 512 characters), ip_address (string, max 45 characters), created_at (timestamp), expires_at (timestamp)
7. THE Database SHALL define indexes on: User.email, File.user_id, Refresh_Token.token_hash, Refresh_Token.user_id, User_Session.token_hash, User_Session.user_id, Audit_Log.user_id, and Encryption_Metadata.file_id columns
8. IF a User record is deleted, THEN THE Database SHALL cascade the deletion to all associated File, Refresh_Token, User_Session, and Audit_Log records belonging to that User
9. IF a File record is deleted, THEN THE Database SHALL cascade the deletion to the associated Encryption_Metadata record belonging to that File
10. THE CryptoLock_System SHALL manage all schema changes through Prisma migrations where each migration is stored as a versioned migration file in the repository

### Requirement 13: Storage Layer Abstraction

**User Story:** As a developer, I want the storage layer abstracted behind an interface, so that migration from local storage to cloud providers is straightforward.

#### Acceptance Criteria

1. THE Storage_Layer SHALL implement a common interface with the following operations: save (accepts file data and metadata, returns a storage identifier), retrieve (accepts a storage identifier, returns file data), delete (accepts a storage identifier, removes the file and returns success or failure), and exists (accepts a storage identifier, returns a boolean indicating whether the file is present)
2. WHEN the save operation is called with valid file data, THE Storage_Layer SHALL store the encrypted file in the configured local directory (default: ./uploads) and return a unique storage identifier within 5 seconds for files up to 100 MB
3. THE Storage_Layer SHALL assign each stored file a UUID-based filename (version 4) to avoid collisions, independent of the original filename provided by the caller
4. IF the save operation fails due to insufficient disk space or write permission errors, THEN THE Storage_Layer SHALL return an error indication specifying the failure reason without partially writing the file to disk
5. THE Storage_Layer SHALL allow replacement of the local implementation with an AWS S3 or Azure Blob implementation without modifications to the File_Service or Encryption_Engine, requiring only a change in dependency injection configuration
6. IF the retrieve or delete operation is called with a storage identifier that does not correspond to an existing file, THEN THE Storage_Layer SHALL return an error indication that the file was not found
7. THE Storage_Layer SHALL accept the storage directory path as a configuration parameter at initialization, validated to confirm the directory exists and is writable before accepting operations

### Requirement 14: Frontend Application

**User Story:** As a user, I want a responsive and intuitive web interface, so that I can manage my encrypted files without technical knowledge.

#### Acceptance Criteria

1. THE Frontend_App SHALL provide a Landing Page, Login Page, Register Page, Dashboard, Upload Page, File Manager, User Profile Page, Settings Page, and a 404 Page, each accessible via a distinct URL path
2. THE Frontend_App SHALL use React Router for client-side navigation between pages without full page reloads
3. THE Frontend_App SHALL support drag-and-drop file upload on the Upload Page by accepting files dropped onto a designated drop zone area
4. THE Frontend_App SHALL display a progress bar for each file being uploaded showing percentage complete, updated at least every 2 seconds during active upload
5. THE Frontend_App SHALL display toast notifications (via React Toastify) for success, error, and informational events, each visible for at least 3 seconds before auto-dismissing
6. WHEN a user is not authenticated and navigates to a protected route, THE Frontend_App SHALL redirect to the Login Page and preserve the originally requested URL for redirect after successful login
7. THE Frontend_App SHALL display on the Dashboard: total file count, total storage used in human-readable format (KB, MB, GB), the 5 most recently uploaded files, encryption status per file (encrypted indicator), a storage usage chart, and user information (name, email, member since date)
8. THE Frontend_App SHALL provide file preview capabilities for images (JPEG, PNG, GIF, WebP), PDFs, and plain text files within the File Manager, displayed inline without requiring file download
9. THE Frontend_App SHALL support search (text input filtering by filename), sort (by name, size, or date in ascending or descending order), and pagination controls (page navigation with configurable page size) in the File Manager
10. THE Frontend_App SHALL be responsive and render correctly on viewports from 320px to 2560px width

### Requirement 15: REST API Design

**User Story:** As a frontend developer, I want a consistent and well-structured REST API, so that integration is predictable and maintainable.

#### Acceptance Criteria

1. THE API_Gateway SHALL expose POST /api/auth/register accepting a JSON body with email, password, and name fields
2. THE API_Gateway SHALL expose POST /api/auth/login accepting a JSON body with email and password fields
3. THE API_Gateway SHALL expose POST /api/auth/logout requiring a valid JWT_Token in the Authorization header
4. THE API_Gateway SHALL expose POST /api/auth/refresh accepting a JSON body with the refresh token
5. THE API_Gateway SHALL expose GET /api/user/profile requiring a valid JWT_Token in the Authorization header
6. THE API_Gateway SHALL expose POST /api/files/upload accepting multipart/form-data with one or more file fields, requiring a valid JWT_Token
7. THE API_Gateway SHALL expose GET /api/files accepting optional query parameters: search (string), sortBy (name|size|date), sortOrder (asc|desc), page (integer), and pageSize (integer)
8. THE API_Gateway SHALL expose GET /api/files/:id returning file metadata as JSON, requiring a valid JWT_Token
9. THE API_Gateway SHALL expose GET /api/files/:id/download returning the decrypted file as a binary stream, requiring a valid JWT_Token
10. THE API_Gateway SHALL expose PUT /api/files/:id accepting a JSON body with filename field for renaming, requiring a valid JWT_Token
11. THE API_Gateway SHALL expose DELETE /api/files/:id requiring a valid JWT_Token
12. THE API_Gateway SHALL return consistent JSON error responses with structure: { error: string, message: string, statusCode: number } for all error conditions
13. THE API_Gateway SHALL return 404 Not Found with the standard error JSON structure for requests to undefined routes
14. THE API_Gateway SHALL include a request correlation identifier (X-Request-Id header) in all responses for traceability

### Requirement 16: Environment Configuration and Deployment

**User Story:** As a DevOps engineer, I want the application containerized and configurable via environment variables, so that deployment is repeatable and environment-specific.

#### Acceptance Criteria

1. THE CryptoLock_System SHALL provide a Docker Compose configuration that starts the frontend, backend, and PostgreSQL database as separate services with defined inter-service networking, startup dependency order, and a persistent volume for the PostgreSQL data directory
2. THE CryptoLock_System SHALL load all sensitive configuration (database URL, JWT secret, encryption master key) from environment variables and SHALL NOT include any sensitive values in image layers or version-controlled files
3. WHEN the application starts, THE CryptoLock_System SHALL validate that all required environment variables are present and non-empty within 10 seconds of container start
4. IF any required environment variable is missing or empty at startup, THEN THE CryptoLock_System SHALL exit with a non-zero exit code and output an error message to stderr identifying each missing variable by name
5. THE CryptoLock_System SHALL provide a Dockerfile for the backend service using a multi-stage build producing a final image no larger than 200 MB uncompressed
6. THE CryptoLock_System SHALL provide a Dockerfile for the frontend service using a multi-stage build with Nginx for serving static assets
7. THE CryptoLock_System SHALL provide an Nginx configuration template for reverse proxy routing requests to backend and frontend services, with SSL termination support via configurable certificate and key file paths
8. THE CryptoLock_System SHALL provide a .env.example file listing all required environment variables, each with a comment describing its purpose and expected format
9. THE CryptoLock_System SHALL define a health check for each service in the Docker Compose configuration such that docker compose ps reports service health status within 30 seconds of container start

### Requirement 17: Error Handling and Logging

**User Story:** As a developer and operator, I want structured error handling and logging, so that issues can be diagnosed and resolved quickly.

#### Acceptance Criteria

1. THE API_Gateway SHALL catch all unhandled errors via a global error handler middleware and return a JSON response with HTTP status 500 containing only a generic error indicator and a request correlation identifier, excluding stack traces, file paths, database queries, environment variables, and cryptographic parameters from the response body
2. THE CryptoLock_System SHALL log all errors with structured format including ISO 8601 timestamp, error type, message, stack trace, and request context consisting of HTTP method, request path, request correlation identifier, and authenticated user identifier
3. THE CryptoLock_System SHALL use distinct log levels (error, warn, info, debug) and configure the active level via environment variable, defaulting to "info" level if the environment variable is not set or contains an invalid value
4. IF an unexpected error occurs during file encryption or decryption, THEN THE Encryption_Engine SHALL log the error details and return an error response that identifies the failed operation and affected file reference without exposing encryption keys, algorithm parameters, initialization vectors, or internal state
5. THE CryptoLock_System SHALL exclude sensitive values including encryption keys, authentication tokens, passwords, and file contents from all log entries regardless of log level
6. IF the logging mechanism fails to write a log entry, THEN THE CryptoLock_System SHALL fall back to standard error output and continue processing the original request without interruption

### Requirement 18: Project Architecture

**User Story:** As a developer, I want the codebase organized following MVC architecture with clear separation of concerns, so that the system is maintainable and scalable.

#### Acceptance Criteria

1. THE CryptoLock_System SHALL organize the backend into separate directories for controllers, services, repositories, middleware, utilities, routes, validators, and configuration
2. THE CryptoLock_System SHALL enforce layer separation such that controllers contain no direct database or ORM calls, services contain no references to HTTP request or response objects, and repositories contain no business logic beyond data access queries
3. THE CryptoLock_System SHALL implement dependency injection by accepting service and repository dependencies as constructor or function parameters rather than importing and instantiating concrete implementations directly within consuming modules
4. THE CryptoLock_System SHALL organize the frontend into separate directories for pages, components, hooks, services (API calls), utilities, and context/state management
5. THE CryptoLock_System SHALL structure frontend pages as route-level containers that compose reusable components, where reusable components reside in the components directory and do not make direct API calls
