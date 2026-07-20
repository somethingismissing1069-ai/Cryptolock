# File Encryption Flow Diagram

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as Backend API
    participant ES as Encryption Service
    participant FS as File Storage
    participant DB as PostgreSQL

    Note over U,DB: FILE UPLOAD (Encryption)
    U->>FE: Select file(s) to upload
    FE->>API: POST /api/files/upload<br/>(multipart/form-data + JWT)
    API->>API: Validate JWT token
    API->>API: Validate file size (≤50MB)<br/>Validate MIME type
    API->>API: Sanitize filename
    API->>ES: encrypt(fileBuffer)
    ES->>ES: Generate DEK (256-bit via CSPRNG)
    ES->>ES: Generate IV (128-bit via CSPRNG)
    ES->>ES: AES-256-GCM encrypt file content
    ES->>ES: Encrypt DEK with Master Key (envelope)
    ES->>ES: Encrypt IV with Master Key (envelope)
    ES-->>API: {encryptedData, encryptedKey, encryptedIV, authTag}
    API->>FS: Store encrypted file bytes
    FS-->>API: storageId
    API->>DB: Save file metadata + encryption metadata
    DB-->>API: fileRecord
    API->>DB: Audit log (file.upload)
    API-->>FE: 201 {id, filename, size, mimeType}
    FE-->>U: Upload success notification

    Note over U,DB: FILE DOWNLOAD (Decryption)
    U->>FE: Click download
    FE->>API: GET /api/files/:id/download (JWT)
    API->>API: Validate JWT token
    API->>DB: Fetch file + encryption metadata
    DB-->>API: {storagePath, encryptedKey, encryptedIV, authTag}
    API->>API: Verify file ownership (userId match)
    API->>FS: Retrieve encrypted bytes
    FS-->>API: encryptedData
    API->>ES: decrypt({encryptedData, encryptedKey, encryptedIV, authTag})
    ES->>ES: Decrypt DEK with Master Key
    ES->>ES: Decrypt IV with Master Key
    ES->>ES: AES-256-GCM decrypt (verify authTag)
    ES-->>API: plaintext Buffer (IN MEMORY ONLY)
    API->>DB: Audit log (file.download)
    API-->>FE: Binary response + Content-Disposition
    FE-->>U: File download starts
    Note over API: Plaintext NEVER written to disk
```

## How to Use
- Render in mermaid.live or VS Code Mermaid plugin
- Export as PNG for inclusion in report Section 2.2
