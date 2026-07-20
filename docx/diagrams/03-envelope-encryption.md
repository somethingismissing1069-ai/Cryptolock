# Envelope Encryption Architecture

```mermaid
graph TD
    subgraph Upload["File Upload Process"]
        FILE[Original File<br/>Plaintext]
        DEK[Data Encryption Key<br/>256-bit AES Key<br/>Generated via CSPRNG]
        IV[Initialization Vector<br/>128-bit<br/>Generated via CSPRNG]
        
        FILE -->|AES-256-GCM| CIPHER[Encrypted File<br/>+ Auth Tag]
        DEK -->|Used for| CIPHER
        IV -->|Used for| CIPHER
    end

    subgraph Envelope["Envelope Encryption Layer"]
        MASTER[Master Key<br/>256-bit<br/>From ENV variable]
        
        DEK -->|Encrypted with Master Key<br/>AES-256-GCM| ENC_DEK[Encrypted DEK]
        IV -->|Encrypted with Master Key<br/>AES-256-GCM| ENC_IV[Encrypted IV]
        MASTER -.->|Encrypts| ENC_DEK
        MASTER -.->|Encrypts| ENC_IV
    end

    subgraph Storage["Storage Layer"]
        CIPHER -->|Filesystem| DISK[(Encrypted File<br/>on Disk)]
        ENC_DEK -->|Database| DB_KEYS[(encryption_metadata<br/>table)]
        ENC_IV -->|Database| DB_KEYS
        CIPHER -->|Auth Tag| DB_KEYS
    end

    subgraph Security["Security Properties"]
        S1[❌ Filesystem alone<br/>cannot decrypt]
        S2[❌ Database alone<br/>cannot decrypt]
        S3[❌ Both without Master Key<br/>cannot decrypt]
        S4[✅ All three required<br/>for decryption]
    end

    style Upload fill:#e8f5e9
    style Envelope fill:#fff8e1
    style Storage fill:#e3f2fd
    style Security fill:#fce4ec
```

## How to Use
- Render and export as PNG
- Include in report Section 2.2 (Envelope Encryption)
- Shows the three-component separation that provides security
