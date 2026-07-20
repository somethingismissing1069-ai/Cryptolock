# Authentication Flow with Token Rotation

```mermaid
sequenceDiagram
    participant U as User
    participant FE as Frontend
    participant API as Backend
    participant DB as Database

    Note over U,DB: LOGIN FLOW
    U->>FE: Enter email + password
    FE->>API: POST /api/auth/login
    API->>DB: Find user by email
    DB-->>API: user record (or null)
    API->>API: bcrypt.compare(password, hash)<br/>Always runs (constant-time)
    alt Valid credentials
        API->>API: Generate JWT (15min expiry)
        API->>API: Generate refresh token (48 bytes CSPRNG)
        API->>API: SHA-256 hash refresh token
        API->>DB: Store hashed refresh token
        API-->>FE: {accessToken, refreshToken}
        FE->>FE: Store tokens in localStorage
        FE-->>U: Redirect to Dashboard
    else Invalid credentials
        API->>DB: Audit log (login_failed)
        API-->>FE: 401 "Invalid email or password"
        FE-->>U: Show error toast
    end

    Note over U,DB: TOKEN REFRESH (Rotation)
    FE->>API: POST /api/auth/refresh {refreshToken}
    API->>API: SHA-256 hash the token
    API->>DB: Find token by hash
    alt Token valid & not revoked
        API->>DB: Revoke old token (set revoked_at)
        API->>API: Generate new JWT + new refresh token
        API->>DB: Store new hashed refresh token
        API-->>FE: {newAccessToken, newRefreshToken}
    else Token already revoked (THEFT DETECTED)
        API->>DB: Revoke ALL tokens for user
        API-->>FE: 401 "Token reuse detected"
        FE-->>U: Force logout, redirect to login
    else Token expired
        API-->>FE: 401 "Refresh token expired"
    end
```

## How to Use
- Render and export as PNG
- Include in report Section 2.4 (JWT Authentication)
- Highlights the reuse detection security mechanism
