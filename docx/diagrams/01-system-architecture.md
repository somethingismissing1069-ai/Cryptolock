# System Architecture Diagram

```mermaid
graph TB
    subgraph Client["Client (Browser)"]
        FE[React Frontend<br/>Vite + TailwindCSS]
    end

    subgraph Docker["Docker Compose"]
        subgraph Nginx["Nginx Reverse Proxy"]
            STATIC[Static Files<br/>HTML/CSS/JS]
            PROXY[API Proxy<br/>/api/* → Backend]
        end

        subgraph Backend["Node.js Backend"]
            EXPRESS[Express Server<br/>Port 3000]
            AUTH[Auth Service<br/>JWT + bcrypt]
            ENCRYPT[Encryption Service<br/>AES-256-GCM]
            FILE[File Service<br/>Upload/Download]
            STORAGE[Local Storage<br/>Encrypted Files]
        end

        subgraph Database["PostgreSQL 16"]
            USERS[(users)]
            FILES[(files)]
            ENC_META[(encryption_metadata)]
            TOKENS[(refresh_tokens)]
            AUDIT[(audit_logs)]
        end
    end

    FE -->|HTTPS Port 80| Nginx
    STATIC -->|Serves| FE
    PROXY -->|Forwards| EXPRESS
    EXPRESS --> AUTH
    EXPRESS --> FILE
    FILE --> ENCRYPT
    FILE --> STORAGE
    AUTH --> USERS
    FILE --> FILES
    ENCRYPT --> ENC_META
    AUTH --> TOKENS
    EXPRESS --> AUDIT

    style Client fill:#e1f5fe
    style Docker fill:#f5f5f5
    style Nginx fill:#c8e6c9
    style Backend fill:#fff3e0
    style Database fill:#fce4ec
```

## How to Use
- Render this in any Mermaid-compatible viewer (VS Code, GitHub, mermaid.live)
- Export as PNG/SVG for inclusion in the report
- Screenshot this rendered diagram for the DOCX
