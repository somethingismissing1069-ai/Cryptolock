# Design Document: App Navigation & Theme

## Overview

This feature introduces a persistent sidebar navigation layout (AppLayout) and a dark/light theme system for all authenticated pages in the CryptoLock application. The design builds on the existing React + TypeScript + Tailwind CSS stack and follows the same patterns established by the AdminLayout component.

**Key goals:**
- Provide consistent navigation across all protected routes (Dashboard, Upload, Files, Profile, Settings)
- Enable users to switch between dark and light themes with immediate visual feedback
- Persist theme preference in localStorage across sessions
- Support responsive behavior with a collapsible sidebar on mobile viewports
- Maintain accessibility with semantic HTML and ARIA attributes

**Current state:** The application already has a working `ThemeContext`, `AppLayout`, and route structure in place. This design formalizes the requirements and ensures complete coverage of responsive behavior, accessibility, and edge cases.

## Architecture

```mermaid
graph TD
    subgraph "React Component Tree"
        BrowserRouter --> ThemeProvider
        ThemeProvider --> AuthProvider
        AuthProvider --> Routes

        Routes --> PublicRoutes["Public Routes (Landing, Login, Register)"]
        Routes --> ProtectedRoute
        ProtectedRoute --> AppLayout
        AppLayout --> Sidebar
        AppLayout --> MainContent["Main Content (Outlet)"]

        Sidebar --> Brand["Brand Section"]
        Sidebar --> NavLinks["Navigation Links"]
        Sidebar --> ThemeToggle["Theme Toggle"]
        Sidebar --> UserInfo["User Info"]
        Sidebar --> LogoutBtn["Logout Button"]

        MainContent --> Dashboard
        MainContent --> Upload
        MainContent --> FileManager
        MainContent --> Profile
        MainContent --> Settings
    end

    subgraph "Context Layer"
        ThemeContext["ThemeContext\n- theme: 'light' | 'dark'\n- toggleTheme()"]
        AuthContext["AuthContext\n- user\n- isAuthenticated\n- logout()"]
    end

    ThemeProvider -.-> ThemeContext
    AuthProvider -.-> AuthContext
    AppLayout -.->|consumes| ThemeContext
    AppLayout -.->|consumes| AuthContext

    subgraph "External"
        LocalStorage["localStorage\n- theme key"]
        DOMRoot["document.documentElement\n- .dark class"]
    end

    ThemeContext -->|persist/read| LocalStorage
    ThemeContext -->|add/remove class| DOMRoot
```

### Component Hierarchy in Router

```
<BrowserRouter>
  <ThemeProvider>
    <AuthProvider>
      <Routes>
        <Route element={<ProtectedRoute />}>      ← auth guard
          <Route element={<AppLayout />}>          ← sidebar + layout
            <Route path="/dashboard" ... />
            <Route path="/upload" ... />
            <Route path="/files" ... />
            <Route path="/profile" ... />
            <Route path="/settings" ... />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  </ThemeProvider>
</BrowserRouter>
```

**Design decision:** `ThemeProvider` wraps `AuthProvider` at the top level so theme is available globally (including public pages if needed in the future). `AppLayout` is nested inside `ProtectedRoute` so it only renders for authenticated users.

## Components and Interfaces

### ThemeContext (`frontend/src/context/ThemeContext.tsx`)

**Responsibilities:**
- Manage current theme state (`'light' | 'dark'`)
- Toggle between themes
- Persist preference to localStorage
- Sync the `dark` class on `document.documentElement`
- Handle invalid/missing localStorage values gracefully

**Interface:**
```typescript
type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
}

function ThemeProvider({ children }: { children: ReactNode }): JSX.Element;
function useTheme(): ThemeContextType; // throws if used outside ThemeProvider
```

**Initialization logic:**
1. Read `localStorage.getItem('theme')`
2. If value is `'dark'` or `'light'` → use it
3. If value is anything else or missing → default to `'light'`
4. Apply/remove `dark` class on `document.documentElement`

**Design decisions:**
- The existing implementation checks `prefers-color-scheme`, but per Requirement 4.2/4.3, the spec requires defaulting to `'light'` when no valid stored value exists. The implementation should be updated to remove the `prefers-color-scheme` fallback and strictly default to `'light'`.
- localStorage errors are caught silently — theme still works for the session (Requirement 4.5).

### AppLayout (`frontend/src/components/AppLayout.tsx`)

**Responsibilities:**
- Render the sidebar navigation alongside page content
- Manage mobile sidebar open/close state
- Provide responsive behavior at the 768px breakpoint

**Interface:**
```typescript
function AppLayout(): JSX.Element;
```

**Internal state:**
```typescript
const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
```

**Structure:**
```
┌──────────────────────────────────────────────────────┐
│ AppLayout (min-h-screen flex)                        │
│ ┌────────────┐ ┌──────────────────────────────────┐  │
│ │  Sidebar   │ │        Main Content              │  │
│ │  (fixed)   │ │        (ml-64, Outlet)           │  │
│ │            │ │                                  │  │
│ │  Brand     │ │                                  │  │
│ │  Nav Links │ │                                  │  │
│ │  --------- │ │                                  │  │
│ │  User Info │ │                                  │  │
│ │  Theme Tog │ │                                  │  │
│ │  Logout    │ │                                  │  │
│ └────────────┘ └──────────────────────────────────┘  │
└──────────────────────────────────────────────────────┘
```

### Sidebar Navigation Items

```typescript
const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: HomeIcon },
  { to: '/upload', label: 'Upload', icon: ArrowUpTrayIcon, prominent: true },
  { to: '/files', label: 'Files', icon: FolderIcon },
  { to: '/profile', label: 'Profile', icon: UserIcon },
  { to: '/settings', label: 'Settings', icon: CogIcon },
];
```

The Upload link is marked `prominent: true` to receive distinct visual styling (Requirement 7).

### NavLink Active State

Uses react-router-dom's `NavLink` with its `isActive` render prop:
- Active: `bg-gray-100 text-indigo-700 dark:bg-indigo-600 dark:text-white` + `aria-current="page"`
- Inactive: `text-gray-600 dark:text-gray-300` with hover states

### Mobile Responsive Behavior

- **Below 768px:** Sidebar hidden by default; hamburger button appears at top-left
- **Opening:** Sidebar slides in as overlay with `fixed inset-0 z-40`; semi-transparent backdrop (`bg-black/50`) covers content; body scroll locked
- **Closing triggers:** Navigation link click, backdrop click, viewport resize ≥768px
- **≥768px:** Sidebar permanently visible; hamburger button hidden via `md:hidden`

**Implementation approach:** Use Tailwind responsive classes (`md:translate-x-0`, `-translate-x-full`) with CSS transitions for smooth open/close. A `useEffect` with a `matchMedia` listener handles the viewport resize case.

### Accessibility

| Element | Implementation |
|---------|---------------|
| Sidebar container | `<nav aria-label="Main navigation">` |
| Active link | `aria-current="page"` via NavLink |
| Theme toggle | `aria-label="Switch to {opposite} mode"` |
| Mobile toggle | `aria-label="Open navigation menu"` / `aria-label="Close navigation menu"` |
| Mobile backdrop | `aria-hidden="true"` |

## Data Models

### Theme State

```typescript
type Theme = 'light' | 'dark';
```

Persisted as a plain string in `localStorage` under the key `"theme"`.

### Navigation Item

```typescript
interface NavItem {
  to: string;         // route path
  label: string;      // display text
  icon: React.ComponentType<{ className?: string }>;  // Heroicon component
  prominent?: boolean; // if true, styled distinctly (Upload button)
}
```

### User Info (from AuthContext)

```typescript
interface User {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}
```

No new data models are introduced — the feature consumes existing `User` from AuthContext and manages only a `Theme` string in localStorage.

