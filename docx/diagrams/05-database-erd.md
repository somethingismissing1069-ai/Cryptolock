# Database Entity Relationship Diagram

```mermaid
erDiagram
    USERS {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar name
        varchar role "user | super_admin"
        varchar status "active | disabled"
        timestamp created_at
        timestamp updated_at
    }

    FILES {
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

    ENCRYPTION_METADATA {
        uuid id PK
        uuid file_id FK_UK
        text encryption_key "Envelope-encrypted DEK"
        text iv "Envelope-encrypted IV"
        text auth_tag "GCM auth tag"
        varchar algorithm "aes-256-gcm"
        timestamp created_at
    }

    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK "SHA-256 hash"
        timestamp expires_at
        timestamp created_at
        timestamp revoked_at "NULL if active"
    }

    USER_SESSIONS {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        varchar user_agent
        varchar ip_address
        timestamp created_at
        timestamp expires_at
    }

    AUDIT_LOGS {
        uuid id PK
        uuid user_id FK "nullable"
        varchar action
        varchar resource_type
        varchar resource_id
        varchar ip_address
        timestamp timestamp
    }

    USERS ||--o{ FILES : "owns"
    USERS ||--o{ REFRESH_TOKENS : "has"
    USERS ||--o{ USER_SESSIONS : "has"
    USERS ||--o{ AUDIT_LOGS : "generates"
    FILES ||--|| ENCRYPTION_METADATA : "has"
```

## How to Use
- Render and export as PNG
- Include in report Section 4 (Database Schema)
