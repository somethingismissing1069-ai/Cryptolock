# Requirements Document

## Introduction

The Admin Panel feature adds a privileged Super Admin interface to CryptoLock, enabling a single designated administrator to monitor system activity, manage users, and oversee all encrypted files stored in the system. The Super Admin account is provisioned through environment variables (not via user registration), and the admin panel is accessible through a dedicated frontend section and protected backend API endpoints. Only one Super Admin exists system-wide — no other admin roles or multiple admin accounts are supported.

## Glossary

- **Admin_Panel**: The dedicated frontend section (routed under /admin/*) providing the Super Admin with system management capabilities
- **Super_Admin**: The single privileged administrator account created from environment-configured credentials (ADMIN_EMAIL, ADMIN_PASSWORD), distinct from regular User accounts
- **Admin_Auth_Service**: The backend authentication module responsible for Super Admin login, session management, and credential validation
- **Admin_API**: The set of backend REST API endpoints under /api/admin/* that provide administrative data and operations, accessible only to the authenticated Super Admin
- **Admin_Middleware**: The Express middleware that verifies the requesting user is the authenticated Super Admin before allowing access to Admin_API endpoints
- **System_Statistics**: Aggregated metrics including total registered users, total uploaded files, and total storage consumed across all users
- **User_Management**: The capability for the Super Admin to view all users, inspect user details, and disable or enable user accounts
- **File_Overview**: The capability for the Super Admin to view metadata of all files across all users without access to decrypted file content

## Requirements

### Requirement 1: Super Admin Account Provisioning

**User Story:** As a system operator, I want a single Super Admin account created from environment configuration, so that administrative access is controlled outside the application's registration flow.

#### Acceptance Criteria

1. WHEN the backend application starts, THE Admin_Auth_Service SHALL check whether a Super Admin record exists in the Database and create one using the ADMIN_EMAIL and ADMIN_PASSWORD environment variables if no Super Admin record exists
2. THE Admin_Auth_Service SHALL hash the ADMIN_PASSWORD using bcrypt with a cost factor of at least 12 before storing the Super Admin record in the Database
3. THE Admin_Auth_Service SHALL mark the Super Admin record with a role field set to "super_admin" to distinguish the account from regular User records
4. IF the ADMIN_EMAIL or ADMIN_PASSWORD environment variables are not set at application startup, THEN THE Admin_Auth_Service SHALL log a warning and skip Super Admin provisioning without crashing the application
5. IF a Super Admin record already exists in the Database with the configured ADMIN_EMAIL, THEN THE Admin_Auth_Service SHALL not create a duplicate record and SHALL not modify the existing record's password
6. THE CryptoLock_System SHALL enforce that at most one record with role "super_admin" exists in the Database at any time

### Requirement 2: Super Admin Authentication

**User Story:** As the Super Admin, I want to log in through a dedicated admin login endpoint, so that admin authentication is separated from regular user authentication.

#### Acceptance Criteria

1. THE Admin_API SHALL expose POST /api/admin/login accepting a JSON body with email and password fields
2. WHEN a login request is received with the correct Super Admin email and password, THE Admin_Auth_Service SHALL return a JWT_Token with a "role" claim set to "super_admin" and an expiration time of 15 minutes, and a Refresh_Token with an expiration time of 7 days
3. WHEN a login request is received with incorrect credentials, THE Admin_Auth_Service SHALL return a 401 Unauthorized error with a generic message "Invalid credentials" without indicating whether the email or password was incorrect
4. IF a login request is received with an email that does not belong to the Super Admin account, THEN THE Admin_Auth_Service SHALL return a 401 Unauthorized error with the same generic message and comparable response time as an incorrect password attempt
5. WHEN a Super Admin login succeeds, THE Admin_Auth_Service SHALL record the login event in the Audit_Log with action "admin.login", the Super Admin user identifier, and the requesting IP address
6. WHEN a Super Admin login fails, THE Admin_Auth_Service SHALL record the failed attempt in the Audit_Log with action "admin.login_failed" and the requesting IP address
7. IF more than 5 failed Super Admin login attempts occur from the same IP address within a 15-minute window, THEN THE Admin_Auth_Service SHALL reject subsequent login attempts from that IP for 15 minutes and return a 429 Too Many Requests error

### Requirement 3: Admin Route Protection

**User Story:** As the system operator, I want all admin endpoints protected so that only the authenticated Super Admin can access them.

#### Acceptance Criteria

1. THE Admin_Middleware SHALL verify that incoming requests to /api/admin/* endpoints carry a valid JWT_Token with a "role" claim equal to "super_admin"
2. IF a request to any /api/admin/* endpoint carries a JWT_Token without a "role" claim of "super_admin", THEN THE Admin_Middleware SHALL return a 403 Forbidden error
3. IF a request to any /api/admin/* endpoint carries no JWT_Token or an invalid JWT_Token, THEN THE Admin_Middleware SHALL return a 401 Unauthorized error
4. IF a request to any /api/admin/* endpoint carries an expired JWT_Token, THEN THE Admin_Middleware SHALL return a 401 Unauthorized error with a message indicating the token has expired
5. THE Admin_Middleware SHALL apply to all routes under the /api/admin/* path prefix except for POST /api/admin/login
6. THE Frontend_App SHALL prevent navigation to /admin/* routes for users who are not authenticated as the Super Admin, redirecting them to the main login page

### Requirement 4: User Management

**User Story:** As the Super Admin, I want to view all registered users and manage their accounts, so that I can oversee platform usage and handle account issues.

#### Acceptance Criteria

1. THE Admin_API SHALL expose GET /api/admin/users accepting optional query parameters: search (string), sortBy (name|email|createdAt), sortOrder (asc|desc), page (integer), and pageSize (integer, default 20, max 100)
2. WHEN a GET request is received at /api/admin/users with a valid Super Admin JWT_Token, THE Admin_API SHALL return a paginated list of all User records including id, email, name, createdAt, file count, and total storage used per user
3. THE Admin_API SHALL exclude password_hash and internal token data from user list responses
4. THE Admin_API SHALL expose GET /api/admin/users/:id returning detailed information for a specific user including id, email, name, createdAt, updatedAt, total file count, total storage used, and account status (active or disabled)
5. IF a GET request to /api/admin/users/:id references a user ID that does not exist, THEN THE Admin_API SHALL return a 404 Not Found error
6. THE Admin_API SHALL expose PATCH /api/admin/users/:id/status accepting a JSON body with a "status" field (value: "active" or "disabled")
7. WHEN a disable request is received for a user account, THE Admin_API SHALL set the user's status to "disabled" in the Database and revoke all active Refresh_Tokens for that user
8. WHEN a user account is disabled, THE Auth_Service SHALL reject login attempts for that user with a 403 Forbidden error indicating the account is disabled
9. WHEN an enable request is received for a disabled user account, THE Admin_API SHALL set the user's status to "active" in the Database, allowing the user to log in again
10. WHEN a user status change occurs, THE Admin_API SHALL record the event in the Audit_Log with action "admin.user_status_change", the target user identifier, the new status, and the Super Admin identifier

### Requirement 5: File Overview

**User Story:** As the Super Admin, I want to view metadata of all files across all users, so that I can monitor storage usage and identify potential issues.

#### Acceptance Criteria

1. THE Admin_API SHALL expose GET /api/admin/files accepting optional query parameters: search (string), userId (UUID to filter by owner), sortBy (name|size|date|owner), sortOrder (asc|desc), page (integer), and pageSize (integer, default 20, max 100)
2. WHEN a GET request is received at /api/admin/files with a valid Super Admin JWT_Token, THE Admin_API SHALL return a paginated list of all File records across all users including file id, original filename, file size, MIME type, upload date, and owner email
3. THE Admin_API SHALL exclude encryption keys, IVs, auth tags, and storage paths from file list responses
4. WHEN a search query is provided, THE Admin_API SHALL filter results by case-insensitive substring matching against filenames
5. WHEN a userId filter is provided, THE Admin_API SHALL return only files belonging to the specified user
6. THE Admin_API SHALL NOT provide file download or decryption capabilities to the Super Admin — the Super Admin can view file metadata only

### Requirement 6: System Statistics Dashboard

**User Story:** As the Super Admin, I want to see an overview of system metrics on the admin dashboard, so that I can quickly assess the platform's status.

#### Acceptance Criteria

1. THE Admin_API SHALL expose GET /api/admin/statistics returning aggregated system metrics
2. WHEN a GET request is received at /api/admin/statistics with a valid Super Admin JWT_Token, THE Admin_API SHALL return: total registered user count, total uploaded file count, total storage used in bytes, number of users registered in the last 30 days, and number of files uploaded in the last 30 days
3. THE Admin_API SHALL compute storage totals by summing the file_size column across all File records in the Database
4. THE Admin_API SHALL return the statistics response within 3 seconds under normal database load

### Requirement 7: Activity Monitoring (Audit Logs)

**User Story:** As the Super Admin, I want to view system activity logs, so that I can monitor for suspicious behavior and troubleshoot issues.

#### Acceptance Criteria

1. THE Admin_API SHALL expose GET /api/admin/audit-logs accepting optional query parameters: userId (UUID), action (string), startDate (ISO 8601 date), endDate (ISO 8601 date), page (integer), and pageSize (integer, default 50, max 200)
2. WHEN a GET request is received at /api/admin/audit-logs with a valid Super Admin JWT_Token, THE Admin_API SHALL return a paginated list of Audit_Log records ordered by timestamp descending, including id, userId, action, resourceType, resourceId, ipAddress, and timestamp
3. WHEN filter parameters are provided, THE Admin_API SHALL apply all specified filters (userId, action, date range) as an intersection (AND logic)
4. THE Admin_API SHALL support filtering audit logs by action prefix using substring matching (filtering by "admin" returns "admin.login", "admin.login_failed", "admin.user_status_change")
5. IF startDate or endDate parameters are not valid ISO 8601 dates, THEN THE Admin_API SHALL return a 400 Bad Request error indicating invalid date format

### Requirement 8: Admin Panel Frontend

**User Story:** As the Super Admin, I want a dedicated admin dashboard interface, so that I can efficiently manage the system through a visual interface.

#### Acceptance Criteria

1. THE Frontend_App SHALL provide an Admin Login page at /admin/login with email and password fields and a submit button
2. THE Frontend_App SHALL provide an Admin Dashboard page at /admin/dashboard displaying system statistics (total users, total files, total storage, recent activity counts)
3. THE Frontend_App SHALL provide a User Management page at /admin/users displaying a searchable, sortable, paginated table of all users with actions to view details and disable/enable accounts
4. THE Frontend_App SHALL provide a File Overview page at /admin/files displaying a searchable, sortable, paginated table of all files with owner information
5. THE Frontend_App SHALL provide an Audit Logs page at /admin/audit-logs displaying filterable, paginated audit log entries
6. WHEN the Super Admin is not authenticated and navigates to any /admin/* route other than /admin/login, THE Frontend_App SHALL redirect to /admin/login
7. THE Frontend_App SHALL display the admin navigation sidebar with links to Dashboard, Users, Files, and Audit Logs sections
8. THE Frontend_App SHALL provide a logout button in the admin navigation that terminates the Super Admin session and redirects to /admin/login
9. THE Frontend_App SHALL display confirmation dialogs before executing destructive actions (disabling a user account)
10. THE Frontend_App SHALL display toast notifications for successful and failed admin operations

### Requirement 9: Database Schema Extension

**User Story:** As a developer, I want the User model extended to support admin roles and account status, so that admin features have proper data backing.

#### Acceptance Criteria

1. THE Database SHALL add a "role" field to the User model with type string (max 20 characters), defaulting to "user", with allowed values "user" and "super_admin"
2. THE Database SHALL add a "status" field to the User model with type string (max 20 characters), defaulting to "active", with allowed values "active" and "disabled"
3. THE Database SHALL create a migration adding the role and status columns to the users table with appropriate default values for existing records
4. THE Database SHALL add an index on the User.role column for efficient Super Admin lookup
5. THE Auth_Service SHALL check the user's status field during login and reject login attempts for users with status "disabled" with a 403 Forbidden error indicating the account is disabled

