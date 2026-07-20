# Attack Mitigation Matrix

```mermaid
graph LR
    subgraph Attacks["Common Attacks"]
        A1[Brute Force]
        A2[User Enumeration]
        A3[Token Theft/Replay]
        A4[MITM]
        A5[XSS/Injection]
        A6[DB Compromise]
        A7[IDOR]
        A8[Privilege Escalation]
    end

    subgraph Defences["CryptoLock Defences"]
        D1[Rate Limiting<br/>5 attempts/15min]
        D2[Constant-time<br/>bcrypt.compare]
        D3[Token Rotation<br/>+ Reuse Detection]
        D4[TLS + HSTS<br/>+ Helmet Headers]
        D5[Zod Validation<br/>+ CSP Headers]
        D6[bcrypt + SHA-256<br/>+ Envelope Encryption]
        D7[Ownership Checks<br/>at Service Layer]
        D8[RBAC Middleware<br/>Role Claim in JWT]
    end

    A1 --> D1
    A2 --> D2
    A3 --> D3
    A4 --> D4
    A5 --> D5
    A6 --> D6
    A7 --> D7
    A8 --> D8

    style Attacks fill:#ffcdd2
    style Defences fill:#c8e6c9
```

## How to Use
- Render and export as PNG
- Include in report Section 3.3 (Protection Against Common Attacks)
