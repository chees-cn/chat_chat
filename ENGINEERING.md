# Engineering Standards

> Virtual Character Chat Platform - Engineering Guidelines

## Table of Contents

1. [Monorepo Structure](#monorepo-structure)
2. [Naming Conventions](#naming-conventions)
3. [Branch Strategy](#branch-strategy)
4. [Commit Standards](#commit-standards)
5. [TDD Workflow](#tdd-workflow)
6. [App Boundaries](#app-boundaries)
7. [Architecture Decisions](#architecture-decisions)

---

## Monorepo Structure

```
virtual-character-chat/
├── apps/
│   ├── backend/          # Node.js API server
│   │   ├── src/
│   │   │   ├── api/          # API route handlers
│   │   │   │   ├── user/     # User-facing endpoints
│   │   │   │   └── admin/    # Admin-only endpoints
│   │   │   ├── services/     # Business logic
│   │   │   ├── models/       # Data models
│   │   │   ├── db/           # Database migrations, seeds
│   │   │   ├── auth/         # JWT, RBAC
│   │   │   ├── sse/          # SSE streaming implementation
│   │   │   └── index.ts      # Entry point
│   │   ├── tests/
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── pwa/              # Mobile PWA (User-facing)
│   │   ├── src/
│   │   │   ├── views/        # Page components
│   │   │   ├── components/   # Reusable UI components
│   │   │   ├── stores/       # Pinia stores
│   │   │   ├── composables/  # Vue composables
│   │   │   ├── api/          # API client
│   │   │   └── main.ts       # Entry point
│   │   ├── public/
│   │   ├── tests/
│   │   ├── package.json
│   │   └── vite.config.ts
│   │
│   └── admin/            # Admin Console
│       ├── src/
│       │   ├── views/        # Page components
│       │   ├── components/   # Reusable UI components
│       │   ├── stores/       # Pinia stores
│       │   ├── composables/  # Vue composables
│       │   ├── api/          # API client
│       │   └── main.ts       # Entry point
│       ├── tests/
│       ├── package.json
│       └── vite.config.ts
│
├── packages/
│   ├── shared/           # Shared utilities, helpers
│   │   ├── src/
│   │   │   ├── utils/
│   │   │   ├── constants/
│   │   │   └── index.ts
│   │   └── package.json
│   │
│   └── contracts/        # API contracts, schemas
│       ├── src/
│       │   ├── schemas/      # Zod schemas
│       │   ├── types/        # TypeScript types
│       │   └── index.ts
│       └── package.json
│
├── .sisyphus/            # Work tracking, evidence
│   ├── plans/
│   ├── evidence/
│   └── notepads/
│
├── package.json          # Root workspace config
├── pnpm-workspace.yaml   # pnpm workspace definition
└── ENGINEERING.md        # This file
```

### Key Principles

- **apps/** contain deployable applications
- **packages/** contain shared libraries imported by apps
- Each workspace has its own `package.json`, dependencies, and build config
- Cross-package imports use `workspace:*` protocol

---

## Naming Conventions

### Files & Directories

| Type | Pattern | Example |
|------|---------|---------|
| Components | PascalCase | `ChatMessage.vue`, `UserProfile.ts` |
| Utilities | camelCase | `formatDate.ts`, `apiClient.ts` |
| Constants | UPPER_SNAKE_CASE | `API_ENDPOINTS.ts`, `ERROR_CODES.ts` |
| Tests | `.test.ts` suffix | `auth.service.test.ts` |
| Directories | kebab-case | `user-profiles/`, `chat-messages/` |

### Code Style

**TypeScript/JavaScript:**
```typescript
// Variables: camelCase
const userSession = await getSession();

// Functions: camelCase, verb-first
function validateToken(token: string): boolean
async function fetchMessages(userId: string): Promise<Message[]>

// Classes/Interfaces: PascalCase
class ChatEngine implements MessageHandler
interface UserSession { ... }

// Types: PascalCase with descriptive suffixes
type MessagePayload = { ... }
type ApiResponse<T> = { ... }

// Enums: PascalCase for name, UPPER_SNAKE for values
enum MessageStatus {
  PENDING = 'pending',
  SENT = 'sent',
  DELIVERED = 'delivered',
  FAILED = 'failed'
}
```

**Vue Components:**
```vue
<!-- Multi-word to avoid HTML conflicts -->
<template>
  <ChatMessageList />
  <UserProfileCard />
</template>

<script setup lang="ts">
// Composables: use prefix
const { messages } = useChatMessages();
const user = useCurrentUser();
</script>
```

### Database

- **Tables**: plural, snake_case → `chat_messages`, `user_sessions`
- **Columns**: snake_case → `created_at`, `character_id`
- **Foreign Keys**: `{table}_id` → `user_id`, `character_id`
- **Indexes**: `idx_{table}_{columns}` → `idx_messages_user_created`

---

## Branch Strategy

### Branch Types

| Branch | Purpose | Lifetime |
|--------|---------|----------|
| `main` | Production-ready code | Permanent |
| `develop` | Integration branch for features | Permanent |
| `feature/*` | New features | Temporary |
| `fix/*` | Bug fixes | Temporary |
| `hotfix/*` | Critical production fixes | Temporary |
| `refactor/*` | Code restructuring | Temporary |
| `docs/*` | Documentation updates | Temporary |

### Workflow

```
main (production)
  ↑
develop (integration)
  ↑
feature/user-auth
feature/sse-streaming
fix/message-pagination
```

### Rules

1. **No direct commits to `main`**
2. **Feature branches branch from `develop`**
3. **All changes via Pull Request with review**
4. **Delete feature branches after merge**
5. **Hotfix branches branch from `main`, merge to both `main` and `develop`**

---

## Commit Standards

### Format

```
<type>(<scope>): <subject>

<body>

<footer>
```

### Types

| Type | Description |
|------|-------------|
| `feat` | New feature |
| `fix` | Bug fix |
| `docs` | Documentation only |
| `style` | Formatting, semicolons, etc. |
| `refactor` | Code restructuring |
| `test` | Adding tests |
| `chore` | Build, deps, tooling |
| `perf` | Performance improvement |

### Scopes

- `backend` - API server changes
- `pwa` - Mobile PWA changes
- `admin` - Admin console changes
- `shared` - Shared utilities
- `contracts` - API contracts
- `db` - Database changes
- `auth` - Authentication/authorization
- `sse` - SSE streaming

### Examples

```
feat(backend): implement JWT token refresh

Add sliding window token refresh with 7-day expiry.
Tokens are rotated on every authenticated request.

Refs: #123
```

```
fix(pwa): resolve message scrolling jump

Message list was jumping to top on new messages.
Now maintains scroll position correctly.

Fixes: #456
```

```
test(backend): add unit tests for ChatService

Coverage: 95% of service methods
Missing: edge case error handling
```

---

## TDD Workflow

### Core Rules

1. **Write test FIRST** - Before implementation
2. **Watch it FAIL** - Red phase
3. **Write MINIMAL code** - Green phase
4. **REFACTOR** - Clean up, keep tests green

### Workflow Steps

```
1. Task Analysis
   ↓
2. Write failing test
   ↓
3. Run test → Confirm RED
   ↓
4. Implement minimal solution
   ↓
5. Run test → Confirm GREEN
   ↓
6. Refactor while GREEN
   ↓
7. Commit: test + implementation
```

### Test File Location

```
src/
  services/
    chat.service.ts
    chat.service.test.ts      # Co-located
tests/
  integration/
    api.test.ts               # Integration tests
  e2e/
    chat-flow.test.ts         # E2E tests
```

### Test Naming

```typescript
// Describe the behavior, not the implementation
describe('ChatService', () => {
  describe('sendMessage', () => {
    it('should save message to database', () => {});
    it('should emit SSE event to subscribers', () => {});
    it('should reject messages exceeding max length', () => {});
    it('should handle database errors gracefully', () => {});
  });
});
```

### Coverage Requirements

| Layer | Minimum Coverage |
|-------|------------------|
| Services | 90% |
| Utils | 90% |
| API Routes | 70% |
| Vue Components | 60% |

### Testing Commands

```bash
# Run all tests
pnpm test

# Run specific workspace tests
pnpm test:backend
pnpm test:pwa

# Watch mode
pnpm --filter backend test:watch

# With coverage
pnpm --filter backend test -- --coverage
```

---

## App Boundaries

### User API Surface (PWA → Backend)

**Base Path:** `/api/v1/`

| Endpoint | Auth | Purpose |
|----------|------|---------|
| `POST /auth/login` | No | User authentication |
| `POST /auth/register` | No | User registration |
| `GET /characters` | Yes | List available characters |
| `GET /characters/:id` | Yes | Get character details |
| `POST /chat/:characterId` | Yes | Start chat session |
| `GET /chat/:sessionId/stream` | Yes | SSE message stream |
| `POST /chat/:sessionId/message` | Yes | Send message |
| `GET /chat/:sessionId/history` | Yes | Get chat history |
| `GET /user/profile` | Yes | User profile |
| `PUT /user/profile` | Yes | Update profile |

### Admin API Surface (Admin → Backend)

**Base Path:** `/api/v1/admin/`

| Endpoint | Auth | Role | Purpose |
|----------|------|------|---------|
| `POST /auth/login` | No | - | Admin authentication |
| `GET /dashboard/stats` | Yes | Admin | Platform statistics |
| `GET /users` | Yes | Admin | List users |
| `GET /users/:id` | Yes | Admin | User details |
| `PUT /users/:id` | Yes | Admin | Update user |
| `DELETE /users/:id` | Yes | Super | Delete user |
| `GET /characters` | Yes | Admin | List all characters |
| `POST /characters` | Yes | Admin | Create character |
| `PUT /characters/:id` | Yes | Admin | Update character |
| `DELETE /characters/:id` | Yes | Admin | Delete character |
| `GET /audit-logs` | Yes | Super | View audit logs |

### Boundary Enforcement

- Admin endpoints require `admin` or `super` role in JWT
- User endpoints accessible with any authenticated JWT
- CORS origins configured per-app:
  - PWA: `https://chat.example.com`
  - Admin: `https://admin.example.com`

---

## Architecture Decisions

### Decision: PWA Only (No Native Mobile)

**Status:** Accepted

**Context:**
Platform requirements include mobile support for both iOS and Android.

**Decision:**
Implement as Progressive Web App (PWA) only. No native iOS or Android apps.

**Rationale:**
- Single codebase for all platforms
- Automatic updates
- Reduced maintenance burden
- Faster time-to-market
- Sufficient for chat-based use case

**Consequences:**
- Limited native device access (acceptable for chat)
- iOS PWA experience is secondary (documented limitation)

---

### Decision: Separate Admin and User Surfaces

**Status:** Accepted

**Decision:**
Admin console is a separate application (`apps/admin`), not integrated into PWA.

**Rationale:**
- Different user personas (admins vs. end users)
- Security isolation
- Independent deployment cycles
- Different UI complexity requirements
- Clear API boundary separation

**Consequences:**
- Duplicate build/deploy pipeline
- Separate authentication flows
- Code sharing via `packages/shared`

---

### Decision: Workspace-per-App Structure

**Status:** Accepted

**Decision:**
Use pnpm workspaces with clear `apps/` vs `packages/` separation.

**Rationale:**
- Clear ownership boundaries
- Independent versioning per package
- Granular dependency management
- Build caching at package level
- Clear publishing boundaries (if needed later)

**Consequences:**
- Initial setup complexity
- Workspace protocol learning curve
- More `package.json` files to maintain

---

### Decision: Contracts Package

**Status:** Accepted

**Decision:**
Create dedicated `packages/contracts` for API schemas and types shared between frontend and backend.

**Rationale:**
- Single source of truth for API contracts
- Runtime validation (Zod) + TypeScript types
- Prevents drift between FE/BE
- Enables generated documentation

**Consequences:**
- Additional build step
- Tight coupling of contracts release with both FE/BE

---

## Compliance Notes

This project handles user data and chat content:

- **Audit Logging:** All admin actions logged to `audit_logs` table
- **Data Retention:** Messages retained per configurable policy (default: 90 days)
- **PII Handling:** User PII encrypted at rest
- **Access Logging:** All API access logged with user ID, timestamp, endpoint
- **Role Enforcement:** RBAC enforced at API gateway, not just UI

---

*Last Updated: March 27, 2026*
*Version: 1.0.0*
