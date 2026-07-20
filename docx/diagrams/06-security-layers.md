# Security Defence-in-Depth Layers

```mermaid
graph TB
    subgraph L1["Layer 1: Network Security"]
        TLS[TLS 1.2/1.3 Encryption]
        HSTS[HSTS Headers]
        CORS[CORS Policy]
    end

    subgraph L2["Layer 2: Application Security"]
        HELMET[Helmet Security Headers]
        RATE[Rate Limiting]
        VALID[Input Validation - Zod]
        SANITIZE[Filename Sanitization]
    end

    subgraph L3["Layer 3: Authentication & Authorization"]
        JWT[JWT Verification]
        RBAC[Role-Based Access Control]
        OWNER[File Ownership Checks]
        REFRESH[Token Rotation + Reuse Detection]
    end

    subgraph L4["Layer 4: Data Security"]
        AES[AES-256-GCM File Encryption]
        ENVELOPE[Envelope Encryption]
        BCRYPT[bcrypt Password Hashing]
        HASH[SHA-256 Token Hashing]
    end

    subgraph L5["Layer 5: Audit & Monitoring"]
        AUDIT_LOG[Comprehensive Audit Logging]
        REQ_ID[Request ID Tracing]
        WINSTON[Winston Structured Logging]
    end

    L1 --> L2 --> L3 --> L4 --> L5

    style L1 fill:#bbdefb
    style L2 fill:#c8e6c9
    style L3 fill:#fff9c4
    style L4 fill:#ffccbc
    style L5 fill:#e1bee7
```

## How to Use
- Render and export as PNG
- Include in report Section 3 (Security Features)
- Shows the layered defence approach
